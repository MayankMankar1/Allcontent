$ErrorActionPreference = 'Stop'
[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null
$appId = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe'
$notifier = [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($appId)
# Windows drops notifications silently when they're switched off, so say so instead.
if ($notifier.Setting -ne 'Enabled') { 'blocked'; exit 0 }
if ($env:TOAST_CHECK) { 'allowed'; exit 0 }
$esc = { param($s) [System.Security.SecurityElement]::Escape($s) }
$xml = New-Object Windows.Data.Xml.Dom.XmlDocument
$xml.LoadXml(@"
<toast activationType="protocol" launch="$(& $esc $env:TOAST_URL)">
  <visual><binding template="ToastGeneric">
    <text>$(& $esc $env:TOAST_TITLE)</text>
    <text>$(& $esc $env:TOAST_BODY)</text>
  </binding></visual>
  <actions><action content="Open Content Automation" activationType="protocol" arguments="$(& $esc $env:TOAST_URL)"/></actions>
</toast>
"@)
$notifier.Show((New-Object Windows.UI.Notifications.ToastNotification $xml))
'shown'
