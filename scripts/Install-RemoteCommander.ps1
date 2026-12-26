[CmdletBinding(SupportsShouldProcess)]
param()
$ErrorActionPreference='Stop'
Push-Location (Split-Path $PSScriptRoot)
try {
    $m=Get-Content vendor/manifest.json -Raw | ConvertFrom-Json
    if ((node -v) -ne $m.node -or (npm.cmd -v) -ne $m.npm) { throw 'Node/npm version mismatch' }
    $names='supergateway','desktop-commander'
    foreach ($n in $names) {
        $tree=git rev-parse "HEAD:vendor/$n"
        if ($LASTEXITCODE -or !$tree -or $tree -ne $m.dependencies.$n.tree) { throw "$n tree mismatch" }
        git diff --quiet HEAD -- "vendor/$n"
        if ($LASTEXITCODE) { throw "$n modified" }
        foreach ($dir in 'dist','node_modules') {
            if (Test-Path "vendor/$n/$dir") { throw "Fresh checkout required: $n/$dir exists" }
        }
    }
    if (!$PSCmdlet.ShouldProcess('vendor','Install locked dependencies and build both packages')) { return }
    foreach ($dir in 'config','logs','backups','secrets') {
        [void][IO.Directory]::CreateDirectory((Join-Path $PWD "runtime/$dir"))
    }
    foreach ($n in $names) {
        Push-Location "vendor/$n"
        try {
            npm.cmd ci --ignore-scripts --include=dev --include=optional --no-audit --no-fund
            if ($LASTEXITCODE) { throw "$n npm ci failed" }
            npm.cmd --ignore-scripts run build
            if ($LASTEXITCODE) { throw "$n build failed" }
            node --check dist/index.js
            if ($LASTEXITCODE) { throw "$n syntax failed" }
            if ((Get-FileHash dist/index.js).Hash -ne $m.dependencies.$n.baselineEntrySha256) { throw "$n entry hash mismatch" }
            Write-Output "$n entry verified"
        } finally { Pop-Location }
    }
} finally { Pop-Location }
