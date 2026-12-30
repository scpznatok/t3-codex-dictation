$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$source = if ($env:T3_CODE_DIR) { $env:T3_CODE_DIR } else { Join-Path $root 'vendor/t3code' }
$installer = [Reflection.Assembly]::Load([IO.File]::ReadAllBytes("$root\dist\Codex Dictation Setup.exe")).GetType('Installer')
$target = Join-Path $env:TEMP ("overlay-test-" + [guid]::NewGuid().ToString('N'))
$resources = Join-Path $target 'resources'
$archive = Join-Path $resources 'server.asar'
$backup = "$archive.codex-dictation.original"
$receipt = "$archive.codex-dictation.receipt"
$clean = "$source/resources/server.asar"
$cleanHash = (Get-FileHash $clean).Hash
function Invoke-Step([string]$name) {
    $op=$installer.GetMethod('Detect').Invoke($null,@([string]$target))
    if ($op.ToString() -ne $name) { throw "Expected $name, found $op" }
    $installer.GetMethod('Apply').Invoke($null,@([string]$target,$op))
}
function Assert-Rejected([string]$name,[string]$reason) {
    $before=(Get-FileHash $archive).Hash
    try { Invoke-Step $name } catch {
        $errorInfo = $_.Exception.GetBaseException()
        if ($reason -eq 'SharingViolation') {
            if ($errorInfo.HResult -ne -2147024864) { throw }
        } elseif ($errorInfo.Message -notlike $reason) { throw }
        if ((Get-FileHash $archive).Hash -ne $before) {throw 'Unexpected write'}
        return
    }
    throw "Expected rejection $reason"
}
function Assert-Removed([string]$hash) {
    if ((Get-FileHash $archive).Hash -ne $hash -or (Test-Path $backup) -or (Test-Path $receipt)) { throw 'Invalid restore' }
}
New-Item -ItemType Directory -Path $resources | Out-Null
try {
    Copy-Item "$source/T3 Code (Beta).exe" $target
    Copy-Item "$source/resources/app.asar" $resources
    Copy-Item $clean $archive
    $lock=[IO.File]::Open("$archive.addons.lock",'CreateNew','Write','None')
    try { Assert-Rejected Install 'Another installer*' } finally { $lock.Dispose() }
    Remove-Item -LiteralPath "$archive.addons.lock"
    $busy=[IO.File]::Open($archive,'Open','Read','Read')
    try { Assert-Rejected Install SharingViolation } finally { $busy.Dispose() }
    Invoke-Step Install
    Move-Item $receipt "$receipt.saved"
    Assert-Rejected Uninstall 'Unverified*'
    Move-Item "$receipt.saved" $receipt
    $saved=[IO.File]::ReadAllBytes($receipt)
    [IO.File]::WriteAllBytes($receipt,[byte[]]@(1,2,3))
    Assert-Rejected Uninstall 'Unverified*'
    [IO.File]::WriteAllBytes($receipt,$saved)
    Add-Content $backup 'bad'
    Assert-Rejected Uninstall 'The backup is damaged'
    Copy-Item $clean $backup -Force
    foreach ($offset in 100,2000000,-1) {
        $stream=[IO.File]::Open($archive,'Open','ReadWrite','None')
        try {
            $pos=if($offset -lt 0){$stream.Length-1}else{$offset}
            $stream.Position=$pos
            $byte=$stream.ReadByte()
            $stream.Position=$pos
            $stream.WriteByte($byte -bxor 1)
        } finally { $stream.Dispose() }
        Assert-Rejected Uninstall 'Unknown or damaged*'
        $stream=[IO.File]::OpenWrite($archive)
        try {$stream.Position=$pos; $stream.WriteByte($byte)}finally{$stream.Dispose()}
    }
    $size=(Get-Item $archive).Length
    Add-Content $archive 'unexpected tail'
    Assert-Rejected Uninstall 'Unknown or damaged*'
    $stream=[IO.File]::OpenWrite($archive)
    try { $stream.SetLength($size) } finally { $stream.Dispose() }
    Invoke-Step Uninstall
    Assert-Removed $cleanHash
    Write-Output 'Lock, failed replace and retry, tampered receipt, backup, header, base and overlay OK'
    # Independent protocol fixture, including a file spanning two integrity blocks.
    $fixture = "$target\unknown.asar"
    $id = python "$root\tests\overlay_fixture.py" $clean $fixture
    if ($LASTEXITCODE -or $id -notmatch '^[a-f0-9]{64}$') { throw 'Fixture generation failed' }
    Copy-Item $fixture $archive -Force
    Copy-Item $clean "$archive.usage-indicator.original"
    Assert-Rejected Install 'Unverified*'
    Add-Type -AssemblyName System.Security
    $entropy = [Text.Encoding]::ASCII.GetBytes("T3-overlay-v1:$($cleanHash.ToLowerInvariant()).usage-indicator")
    $protected = [Security.Cryptography.ProtectedData]::Protect([Text.Encoding]::ASCII.GetBytes($id), $entropy, 'CurrentUser')
    $peerReceipt = "$archive.usage-indicator.receipt"
    [IO.File]::WriteAllBytes($peerReceipt, $protected)
    $peerHash = (Get-FileHash $peerReceipt).Hash
    Invoke-Step Install
    Invoke-Step Uninstall
    Assert-Removed (Get-FileHash $fixture).Hash
    if ((Get-FileHash $peerReceipt).Hash -ne $peerHash -or
        (Get-FileHash "$archive.usage-indicator.original").Hash -ne $cleanHash) { throw 'Peer files changed' }
    Write-Output 'Unseen peer data rejected without receipt and preserved with receipt'
} finally {
    if ((Resolve-Path -LiteralPath $target).Path -eq $target -and (Split-Path $target) -eq $env:TEMP -and (Split-Path $target -Leaf) -match '^overlay-test-[a-f0-9]{32}$') {
        Remove-Item -LiteralPath $target -Recurse -Force
    }
}
