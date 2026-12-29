# Reads the words in pictures with the text recognition of Windows. pictures.py uses it to leave out stills with subtitles, logos or quotes.
# Gives back one line for every picture: its name, a tab, and the words in it.
param([string]$Folder, [int]$Part = 0, [int]$Of = 1)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime], [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType = WindowsRuntime], [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
$task = [WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
function Wait-For($op, $type) { $t = $task.MakeGenericMethod($type).Invoke($null, @($op)); $t.Wait(); $t.Result }
$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages(); $n = 0
foreach ($f in [IO.Directory]::GetFiles($Folder, '*.jpg')) {
  if ($n++ % $Of -ne $Part) { continue }
  $file = Wait-For ([Windows.Storage.StorageFile]::GetFileFromPathAsync($f.Replace('/', '\'))) ([Windows.Storage.StorageFile])
  $s = Wait-For ($file.OpenAsync('Read')) ([Windows.Storage.Streams.IRandomAccessStream])
  $d = Wait-For ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($s)) ([Windows.Graphics.Imaging.BitmapDecoder])
  $b = Wait-For ($d.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
  $r = Wait-For ($engine.RecognizeAsync($b)) ([Windows.Media.Ocr.OcrResult])
  [Console]::Out.WriteLine([IO.Path]::GetFileNameWithoutExtension($f) + "`t" + $r.Text); $b.Dispose(); $s.Dispose()
}
