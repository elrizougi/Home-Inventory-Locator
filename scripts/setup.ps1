param()
$nodePath = "C:\Program Files\nodejs"
if (!(Test-Path $nodePath)) {
  Write-Error "Node.js path not found: $nodePath"
  exit 1
}
$env:Path = "$nodePath;$env:Path"
& "$nodePath\node.exe" -v
& "$nodePath\npm.cmd" -v
& "$nodePath\npm.cmd" install
