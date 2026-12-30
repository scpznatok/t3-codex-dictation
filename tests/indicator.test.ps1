param(
    [Parameter(Mandatory)][string]$IndicatorSetup,
    [string]$LegacyDictation,
    [string]$NextDictation,
    [string]$Indicator011,
    [string]$Indicator012,
    [int]$Seed = 313,
    [ValidateRange(0,500)][int]$RandomSteps = 20,
    [switch]$Smoke
)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$source = if ($env:T3_CODE_DIR) { $env:T3_CODE_DIR } else { Join-Path $root 'vendor/t3code' }
$target = Join-Path $env:TEMP ("dictation-pair-" + [guid]::NewGuid().ToString('N'))
$res = Join-Path $target 'resources'
$file = Join-Path $res 'server.asar'
$prefix = @{D="$file.codex-dictation"; I="$file.usage-indicator"}
$state = @{D=''; I=''}
$known = @{}
$setups = @{}
$paths = @{D="$root/dist/Codex Dictation Setup.exe"; I=$IndicatorSetup; D1=$LegacyDictation; I1=$Indicator011; I2=$Indicator012}
$paths.D3 = $NextDictation
foreach ($key in $paths.Keys) {
    if (!$paths[$key]) { continue }
    $path = (Resolve-Path -LiteralPath $paths[$key]).Path
    $setups[$key] = [Reflection.Assembly]::Load([IO.File]::ReadAllBytes($path)).GetType('Installer',$true)
    Write-Output "$key $((Get-Item -LiteralPath $path).VersionInfo.FileVersion)"
}
function Get-StateHash($path) {
    if (Test-Path -LiteralPath $path) { return (Get-FileHash -LiteralPath $path).Hash }
    return '-'
}
function Invoke-Step([string]$tag) {
    $owner = $tag.Substring(0,1)
    $other = if ($owner -eq 'I') {'D'} else {'I'}
    $peer = $prefix[$other]
    $before = "$(Get-StateHash "$peer.original") $(Get-StateHash "$peer.receipt")"
    $op = if (!$state[$owner]) {'Install'} elseif ($tag -eq $state[$owner]) {'Uninstall'} else {'Update'}
    $type = $setups[$tag]
    $detected = $type.GetMethod('Detect').Invoke($null,@([string]$target))
    if ($detected.ToString() -ne $op) { throw "Expected $tag $op, got $detected" }
    $type.GetMethod('Apply').Invoke($null,@([string]$target,$detected))
    $state[$owner] = if ($op -eq 'Uninstall') {''} else {$tag}
    if ($before -ne "$(Get-StateHash "$peer.original") $(Get-StateHash "$peer.receipt")") { throw 'Peer state changed' }
    $own = $prefix[$owner]
    $backup = if ($state[$owner]) { $known[''] } else {'-'}
    if ((Get-StateHash "$own.original") -ne $backup) { throw 'Wrong backup' }
    if ((Test-Path "$own.receipt") -ne ($state[$owner] -in 'D','D3','I')) { throw 'Wrong receipt state' }
    $id = $state.D + $state.I
    $hash = Get-StateHash $file
    if ($id -and (!$state.D -or !$state.I)) {
        $baseline = "$target/$id.asar"
        if (!(Test-Path $baseline)) { Copy-Item $file $baseline }
        else {
            & "$env:WINDIR/System32/fc.exe" /B $file $baseline | Out-Null
            if ($LASTEXITCODE) { throw "Byte mismatch for $id" }
        }
    }
    if ($known.ContainsKey($id) -and $hash -ne $known[$id]) { throw "Archive mismatch $id" }
    $known[$id] = $hash
    if ((Test-Path "$file.addons.lock") -or (Get-ChildItem $res -Filter '*.tmp*')) { throw 'Leftover files' }
    Write-Output "$tag $op OK"
}
New-Item -ItemType Directory -Path $res | Out-Null
try {
    Copy-Item "$source/T3 Code (Beta).exe" $target
    Copy-Item "$source/resources/app.asar" $res
    Copy-Item "$source/resources/server.asar" $file
    $known[''] = Get-StateHash $file
    foreach ($tag in 'D','I','D3','D1','I1','I2') {
        if ($setups[$tag]) { Invoke-Step $tag; Invoke-Step $tag }
    }
    if ($setups.D3) {
        Invoke-Step I
        Invoke-Step D
        $reader = [IO.File]::OpenRead($file)
        try {
            try { Invoke-Step D3; throw 'Expected a sharing violation' }
            catch { if ($_.Exception.GetBaseException().HResult -ne -2147024864) { throw } }
        } finally { $reader.Dispose() }
        if ((Get-StateHash $file) -ne $known.DI) { throw 'Interrupted update changed the archive' }
        foreach ($tag in 'D3','I','I','D3','I') { Invoke-Step $tag }
    }
    foreach ($old in 'I1','I2') {
        if (!$setups[$old] -or !$setups.D1) { continue }
        foreach ($sequence in @("D1 $old D I D I","D1 $old I D I D","$old D D I I")) {
            foreach ($tag in $sequence.Split(' ')) { Invoke-Step $tag }
        }
    }
    foreach ($sequence in 'IDID','IDDI','DIDI','DIID') {
        foreach ($tag in $sequence.ToCharArray()) { Invoke-Step $tag }
    }
    if ($Smoke) {
        Invoke-Step I
        Invoke-Step D
        Copy-Item "$source/resources/server.asar.unpacked" $res -Recurse
        node "$root/tests/smoke.cjs" $file combined
        if ($LASTEXITCODE) { throw 'Combined UI failed' }
        Invoke-Step I
        Invoke-Step D
    }
    $random = [Random]::new($Seed)
    for ($i=0; $i -lt $RandomSteps; $i++) {
        $tag = ('I','D')[$random.Next(2)]
        if (!$state.I -and !$state.D -and $setups.D1) {
            $tag = ('D1','I1','I2',$tag)[$random.Next(4)]
            if (!$setups[$tag]) { $tag='D' }
        }
        Invoke-Step $tag
    }
    foreach ($tag in 'I','D') {
        if ($state[$tag] -and $state[$tag] -ne $tag) { Invoke-Step $tag }
        if ($state[$tag]) { Invoke-Step $tag }
    }
    if ((Get-StateHash $file) -ne $known['']) { throw 'Final restore failed' }
    Write-Output "Clean restore OK, seed $Seed, $RandomSteps random operations"
} finally {
    if ((Resolve-Path -LiteralPath $target).Path -eq $target -and (Split-Path $target) -eq $env:TEMP -and (Split-Path $target -Leaf) -match '^dictation-pair-[a-f0-9]{32}$') {
        Remove-Item -LiteralPath $target -Recurse -Force
    }
}
