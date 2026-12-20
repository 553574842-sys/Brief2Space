$ErrorActionPreference = 'Stop'
$null=[Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime]
$null=[Windows.Globalization.Language,Windows.Globalization,ContentType=WindowsRuntime]
$null=[Windows.Graphics.Imaging.BitmapDecoder,Windows.Graphics.Imaging,ContentType=WindowsRuntime]
$null=[Windows.Graphics.Imaging.SoftwareBitmap,Windows.Graphics.Imaging,ContentType=WindowsRuntime]
$null=[Windows.Storage.Streams.InMemoryRandomAccessStream,Windows.Storage.Streams,ContentType=WindowsRuntime]
$null=[Windows.Storage.Streams.DataWriter,Windows.Storage.Streams,ContentType=WindowsRuntime]
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTask=([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and $_.GetGenericArguments().Count -eq 1 })[0]
function Wait-LocalOcrOperation($Operation,[type]$ReturnType) {
    $asTask.MakeGenericMethod($ReturnType).Invoke($null,@($Operation)).GetAwaiter().GetResult()
}
$engine=[Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage([Windows.Globalization.Language]::new('zh-Hans-CN'))
if (!$engine) {throw 'Please install Windows Chinese OCR'}
while ($null -ne ($line=[Console]::ReadLine())) {
    $stream=[Windows.Storage.Streams.InMemoryRandomAccessStream]::new()
    $writer=[Windows.Storage.Streams.DataWriter]::new($stream)
    $writer.WriteBytes([Convert]::FromBase64String($line))
    $null=Wait-LocalOcrOperation ($writer.StoreAsync()) ([uint32])
    $null=$writer.DetachStream()
    $writer.Dispose()
    $stream.Seek(0)
    $decoder=Wait-LocalOcrOperation ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $bitmap=Wait-LocalOcrOperation ($decoder.GetSoftwareBitmapAsync([Windows.Graphics.Imaging.BitmapPixelFormat]::Bgra8,[Windows.Graphics.Imaging.BitmapAlphaMode]::Ignore)) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $out=Wait-LocalOcrOperation ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
    $body=ConvertTo-Json -Compress -InputObject @($out.Lines | ForEach-Object { $_.Words | ForEach-Object { $b=$_.BoundingRect; @{x=$b.X+$b.Width/2;y=$b.Y+$b.Height/2;t=$_.Text} } })
    [Console]::WriteLine([Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($body)))
    $bitmap.Dispose()
    $stream.Dispose()
}

