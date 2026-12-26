[CmdletBinding(SupportsShouldProcess)]param()
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot
$entry=Join-Path $root 'src\gateway-proxy.mjs'
$config=Join-Path $root 'runtime\config\gateway.json'
$sg=Join-Path $root 'vendor/supergateway'
if (!(Test-Path -LiteralPath $config -PathType Leaf)) {throw 'Missing runtime/config/gateway.json; copy and edit the template manually'}
if (!$PSCmdlet.ShouldProcess($entry,'Run foreground gateway')) {return}
$lock=[IO.File]::Open((Join-Path $root 'runtime\gateway.lock'),'OpenOrCreate','ReadWrite','None')
try {
 if(Get-NetTCPConnection -State Listen | Where-Object LocalPort -in 18765,18769){throw 'Gateway port occupied'}
 $c=Get-Content -LiteralPath $config -Raw -Encoding UTF8|ConvertFrom-Json
 $m=$c.mcpServers.commander
 if($c.host -ne '127.0.0.1' -or $c.port -ne 18769 -or $m.env.DC_LOCAL_COMMAND_REVIEW -ne '1' -or $m.args -isnot [array] -or $m.args.Count -ne 1){throw 'Invalid gateway configuration'}
 if([IO.Path]::GetFullPath($m.args[0]) -ne [IO.Path]::GetFullPath((Join-Path $root 'vendor/desktop-commander/dist/index.js'))){throw 'Set commander.args[0] to the absolute vendored entry path'}
 foreach($p in @($entry,(Join-Path $sg 'dist\index.js'),$m.command,$m.args[0])){if(!(Test-Path -LiteralPath $p -PathType Leaf)){throw 'Missing executable or entry point'}}
 [IO.Directory]::CreateDirectory((Join-Path $root 'runtime\logs'))|Out-Null
 & (Get-Command node.exe -CommandType Application|Select-Object -First 1).Source $entry
 if($LASTEXITCODE){throw "Proxy exited: $LASTEXITCODE"}
} finally {$lock.Dispose()}
