$ErrorActionPreference='Stop'
$listeners=Get-NetTCPConnection -State Listen
$proxy=$null
foreach($port in 18765,18769){
 $hits=@($listeners|Where-Object LocalPort -eq $port)
 $p=$null
 if($hits.Count -eq 1){$p=Get-CimInstance Win32_Process -Filter "ProcessId=$($hits[0].OwningProcess)"}
 if($port -eq 18765){$proxy=$p.ProcessId}
 [pscustomobject]@{Port=$port;PID=$p.ProcessId;Loopback=($hits.Count -eq 1 -and $hits[0].LocalAddress -in '127.0.0.1','::1');Node=($p.Name -eq 'node.exe');ParentOK=if($port -eq 18769){[bool]$proxy -and $p.ParentProcessId -eq $proxy}else{$null}}
}
