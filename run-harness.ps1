param([Parameter(Mandatory=$true)][string]$Task,[string]$Harness='D:/Deepseek_Harness/resources/app/dsh/node_modules/@deepseek-ai/dsh/lib/bin.js')
$ErrorActionPreference='Stop'
if(!(Test-Path -LiteralPath $Harness)){throw '请指定本机 DeepSeek Harness 的 bin.js 路径'}
$plugin=(Join-Path $PSScriptRoot 'index.mjs').Replace('\','/').Replace("'","''")
$patch=Join-Path ([IO.Path]::GetTempPath()) ("brief2space-"+[Guid]::NewGuid().ToString()+".yml")
try{
 [IO.File]::WriteAllText($patch,("- insert:¶    - id: brief2space¶      name: '$plugin'¶").Replace('¶',[Environment]::NewLine))
 $env:DSH_TOOLS_MODE='native'
 $OutputEncoding=[Text.UTF8Encoding]::new($false)
 $Task | node $Harness --profile headless --patch $patch -
}finally{if(Test-Path -LiteralPath $patch){Remove-Item -LiteralPath $patch}}
