param([string]$Mode, [string]$Time = '19:00', [string]$Node, [string]$Script)
$ErrorActionPreference = 'Stop'
$name = 'Content Automation reminder'
$task = Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue

if ($Mode -eq 'status') {
  # A task left behind by a copy of this folder somewhere else does not count as on.
  if ($task -and $task.State -ne 'Disabled' -and $task.Actions[0].Arguments -like "*$Script*") { 'on' } else { 'off' }
  exit 0
}
if ($Mode -eq 'off') {
  if ($task) { Unregister-ScheduledTask -TaskName $name -Confirm:$false }
  exit 0
}
$action = New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\conhost.exe" -Argument "--headless `"$Node`" `"$Script`""
$trigger = New-ScheduledTaskTrigger -Daily -At $Time
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -MultipleInstances Parallel -ExecutionTimeLimit (New-TimeSpan -Seconds 0)
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings -Force `
  -Description 'Reminds you to post on Medium. Turn it off in Content Automation.' | Out-Null
