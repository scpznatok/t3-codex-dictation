param(
    [Parameter(Mandatory)][string]$IndicatorSetup,
    [Parameter(Mandatory)][string]$PreviousArchive,
    [switch]$Smoke
)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$source = if ($env:T3_CODE_DIR) { $env:T3_CODE_DIR } else { Join-Path $root 'vendor/t3code' }
$manifest = Get-Content "$root\compatibility\indicator-0.1.1\compatibility.json" -Raw | ConvertFrom-Json
$setup = [Reflection.Assembly]::Load([IO.File]::ReadAllBytes("$root\dist\Codex Dictation Setup.exe"))
$dictation = $setup.GetType('Installer', $true)
$indicator = [Reflection.Assembly]::Load([IO.File]::ReadAllBytes((Resolve-Path -LiteralPath $IndicatorSetup).Path)).GetType('Installer', $true)
$server = $setup.GetType('Payload').GetField('Targets').GetValue($null)[0].Server
$previous = (Get-FileHash -LiteralPath $PreviousArchive).Hash
$old = $manifest.targets | Where-Object original -eq $previous
$new = $manifest.targets | Where-Object original -eq $server
$plain = $manifest.targets | Where-Object original -eq $manifest.clean
if (!$old -or !$new -or $previous -eq $server) { throw 'Need two distinct supported Dictation archives' }
$target = Join-Path $env:TEMP ("dictation-pair-" + [guid]::NewGuid().ToString('N'))
$resources = Join-Path $target 'resources'
$archive = Join-Path $resources 'server.asar'
$own = "$archive.codex-dictation.original"
$peer = "$archive.usage-indicator.original"
$clean = "$source\resources\server.asar"

function Assert-Checksum($path, $expected) {
    if ((Get-FileHash -LiteralPath $path).Hash -ne $expected) { throw "Unexpected hash for $path" }
}

function Invoke-Change($type, $expected, $failure) {
    Write-Output "$($type.Assembly.GetName().Name) $expected $failure"
    $op = $type.GetMethod('Detect').Invoke($null,@([string]$target))
    if ($op.ToString() -ne $expected) { throw "Expected $expected, got $op" }
    try {
        $type.GetMethod('Apply').Invoke($null,@([string]$target,$op))
    } catch {
        if ($failure -eq 'SharingViolation' -and $_.Exception.GetBaseException().HResult -eq -2147024864) { return }
        if (!$failure -or $_.Exception.GetBaseException().Message -notlike $failure) { throw }
        return
    }
    if ($failure) { throw "Expected rejection: $failure" }
}

New-Item -ItemType Directory -Path $resources | Out-Null
try {
    Copy-Item -LiteralPath "$source\T3 Code (Beta).exe" -Destination $target
    Copy-Item -LiteralPath "$source\resources\app.asar" -Destination $resources
    Copy-Item -LiteralPath $PreviousArchive -Destination $archive
    Copy-Item -LiteralPath $clean -Destination $own
    Invoke-Change $indicator Install
    Assert-Checksum $archive $old.indicator
    Assert-Checksum $peer $manifest.clean
    $remove = [Enum]::Parse($setup.GetType('Operation'), 'Uninstall')
    $dictation.GetMethod('Apply').Invoke($null,@([string]$target,$remove))
    Assert-Checksum $archive $plain.indicator
    Assert-Checksum $peer $manifest.clean
    if (Test-Path $own) { throw 'Old Dictation backup still present' }
    Invoke-Change $indicator Uninstall
    Assert-Checksum $archive $manifest.clean
    Copy-Item -LiteralPath $PreviousArchive -Destination $archive -Force
    Copy-Item -LiteralPath $clean -Destination $own
    Invoke-Change $indicator Install
    Assert-Checksum $archive $old.indicator
    $guard = [IO.File]::Open("$archive.addons.lock",'CreateNew','Write','None')
    try {
        Invoke-Change $dictation Update 'Another installer*'
        Invoke-Change $indicator Uninstall 'Another installer*'
        if (!(Test-Path "$archive.addons.lock")) { throw 'Lost lock' }
    } finally {
        $guard.Dispose()
        Remove-Item -LiteralPath "$archive.addons.lock"
    }
    Copy-Item -LiteralPath $PreviousArchive -Destination $peer -Force
    Invoke-Change $dictation Update 'Remove Usage Indicator*'
    Assert-Checksum $peer $previous
    Copy-Item -LiteralPath $clean -Destination $peer -Force
    foreach ($path in $own,$peer) {
        Move-Item -LiteralPath $path -Destination "$path.saved"
        Invoke-Change $dictation Update 'Backup not found'
        Set-Content -LiteralPath $path -Value 'damaged'
        Invoke-Change $dictation Update 'The backup is damaged'
        if ((Get-Content -LiteralPath $path) -ne 'damaged') { throw 'Overwrote damaged backup' }
        Remove-Item -LiteralPath $path
        Move-Item -LiteralPath "$path.saved" -Destination $path
    }
    Assert-Checksum $archive $old.indicator
    Invoke-Change $dictation Update
    Assert-Checksum $archive $new.indicator
    Assert-Checksum $own $manifest.clean
    Assert-Checksum $peer $manifest.clean
    Write-Output 'Lock, legacy, missing and damaged backups, combined update OK'
    if ($Smoke) {
        Copy-Item -LiteralPath "$source\resources\server.asar.unpacked" -Destination $resources -Recurse
        node "$root\tests\smoke.cjs" $archive combined
        if ($LASTEXITCODE) { throw 'Combined UI failed' }
    }
    Invoke-Change $dictation Uninstall
    Assert-Checksum $archive $plain.indicator
    Assert-Checksum $peer $manifest.clean
    # An open reader permits staging but denies the final Windows replacement.
    $reader = [IO.File]::OpenRead($archive)
    try {
        Invoke-Change $dictation Install SharingViolation
    } finally { $reader.Dispose() }
    Assert-Checksum $archive $plain.indicator
    Assert-Checksum $peer $manifest.clean
    if ((Test-Path $own) -or (Get-ChildItem $resources -Filter '*.tmp*')) { throw 'Failed install left files' }
    Invoke-Change $indicator Uninstall
    Assert-Checksum $archive $manifest.clean
    Add-Content -LiteralPath $archive -Value 'unknown'
    $unknown = (Get-FileHash $archive).Hash
    try {
        $dictation.GetMethod('Detect').Invoke($null,@([string]$target))
        throw 'Accepted unknown archive'
    } catch {
        if ($_.Exception.GetBaseException().Message -notlike 'Unsupported T3 Code*') { throw }
    }
    Assert-Checksum $archive $unknown
    Write-Output 'Independent removal, failed replacement and unknown archive OK'
} finally {
    if ((Resolve-Path -LiteralPath $target).Path -eq $target -and (Split-Path $target) -eq $env:TEMP -and (Split-Path $target -Leaf) -match '^dictation-pair-[a-f0-9]{32}$') {
        Remove-Item -LiteralPath $target -Recurse -Force
    }
}
