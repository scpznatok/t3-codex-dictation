param([string]$PreviousArchive)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$source = if ($env:T3_CODE_DIR) { $env:T3_CODE_DIR } else { Join-Path $root 'vendor/t3code' }
$assembly = [Reflection.Assembly]::Load([IO.File]::ReadAllBytes("$root\dist\Codex Dictation Setup.exe"))
$installer = $assembly.GetType('Installer')
$target = Join-Path $env:TEMP ("dictation-test-" + [guid]::NewGuid().ToString('N'))
$resources = Join-Path $target 'resources'
$archive = Join-Path $resources 'server.asar'
$backup = "$archive.codex-dictation.original"

function Invoke-SetupTest([string]$expected, [string]$requested) {
    $operation = $installer.GetMethod('Detect').Invoke($null,@([string]$target))
    if ($operation.ToString() -ne $expected) { throw "Expected $expected, found $operation" }
    if ($requested) { $operation = [Enum]::Parse($operation.GetType(), $requested) }
    $installer.GetMethod('Apply').Invoke($null,@([string]$target,$operation))
    Write-Output "$expected -> $operation OK"
}

New-Item -ItemType Directory -Path $resources | Out-Null
try {
    Copy-Item -LiteralPath "$source\T3 Code (Beta).exe" -Destination $target
    Copy-Item -LiteralPath "$source\resources\app.asar" -Destination $resources
    Copy-Item -LiteralPath "$source\resources\server.asar" -Destination $archive
    $original = (Get-FileHash $archive).Hash
    foreach ($invalid in 'relative', 'C:relative', '\\server\share', "$target\..\other") {
        try {
            $installer.GetMethod('Detect').Invoke($null,@([string]$invalid))
            throw 'Accepted an invalid installation path'
        } catch {
            if ($_.Exception.GetBaseException().Message -ne 'Choose a local T3 Code folder') { throw }
        }
    }
    $alternate = $target.Replace('\','/')
    if ($installer.GetMethod('Detect').Invoke($null,@($alternate)).ToString() -ne 'Install') {
        throw 'Failed to resolve alternate Windows path'
    }
    Invoke-SetupTest Install
    $current = (Get-FileHash $archive).Hash
    Invoke-SetupTest Uninstall
    if ((Get-FileHash $archive).Hash -ne $original) { throw 'Restore mismatch' }
    if (!$PreviousArchive) { return }
    Copy-Item -LiteralPath $archive -Destination $backup
    Copy-Item -LiteralPath $PreviousArchive -Destination $archive
    Invoke-SetupTest Update Uninstall
    if ((Get-FileHash $archive).Hash -ne $original -or (Test-Path $backup)) { throw 'Direct removal failed' }
    Copy-Item -LiteralPath $archive -Destination $backup
    Copy-Item -LiteralPath $PreviousArchive -Destination $archive
    Invoke-SetupTest Update
    if ((Get-FileHash $archive).Hash -ne $current -or (Get-FileHash $backup).Hash -ne $original) { throw 'Update mismatch' }
    Invoke-SetupTest Uninstall
    if ((Get-FileHash $archive).Hash -ne $original) { throw 'Restore after update mismatch' }
} finally {
    if ((Resolve-Path -LiteralPath $target).Path -eq $target -and (Split-Path $target) -eq $env:TEMP -and (Split-Path $target -Leaf) -match '^dictation-test-[a-f0-9]{32}$') {
        Remove-Item -LiteralPath $target -Recurse -Force
    }
}
