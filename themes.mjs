const faces={
 Sans:['思源黑体','"Noto Sans SC","Source Han Sans SC","PingFang SC","Microsoft YaHei",sans-serif'],
 Serif:['思源宋体','"Noto Serif SC","Source Han Serif SC","Songti SC","SimSun",serif'],
 Hei:['微软雅黑','"Microsoft YaHei","PingFang SC","Noto Sans SC",sans-serif'],
 Deng:['等线','"DengXian","Microsoft YaHei","PingFang SC",sans-serif']
}
const rows=[
['clay','陶土与砂岩','Terra','FCFAF6 9F432C F1D7C0 F2EEE7 302921 8E7969 695A4E AA4431','Sans',15,550,96,1.15,3.6,1.55,1.65,[7,5],'ring','round',1.5,0.15],
['cedar','雪松与灰绿','Cedar','F7FAF6 20574C D2E6DB E9EFEA 1E3731 687E74 48665F 9C5036','Hei',15,500,94,1.3,3.6,1.6,1.7,[5,5],'solid','round',1.65,0.15],
['graphite','石墨与白纸','Graphite','FFFFFF 252523 FFFFFF F5F5F3 232422 727371 282927 2D2D2B','Deng',16,600,92,1.45,4,1.45,1.6,[9,4],'outline','butt',1.45,0],
['delft','雾蓝与瓷白','Delft','F8FAFD 294F7E D5E2F2 EDF1F7 202F44 697C91 495F7C 9D513B','Sans',15,500,98,1.15,3.2,1.4,1.65,[8,5],'solid','round',1.6,0.36],
['wine','勃艮第与藕灰','Bordeaux','FDF9F7 732E40 F2D8DC EFE7E7 38272C 887079 705968 922E42','Serif',16,600,98,1,3.0,1.3,1.5,[3,4],'ring','round',1.65,0.28],
['ochre','黄铜与麦秆','Ochre','FCFAF2 795318 F1DFC0 F2EEDF 332F24 877859 65593C 994127','Serif',15.5,600,96,1.4,3.5,1.5,1.6,[8,4],'outline','butt',1.55,0.5],
['iris','鸢尾与云灰','Iris','F9F8FD 50447C E0DCF2 EEEBF5 302C45 777189 60567F 93376C','Sans',15,500,94,1.1,3,1.45,1.6,[5,4],'solid','round',1.65,0.2],
['lichen','苔绿与石灰','Lichen','F9F9F3 4C5A34 DDE4C7 EEEFE4 2C3523 737B5F 59644B 9B4B33','Deng',16,600,98,1.25,3.75,1.6,1.6,[8,6],'ring','butt',1.55,0.35],
['night','夜蓝与月白','Cyanotype','142437 BBDDF6 2E4C68 20344B EAF2FB 91AABE B2C7DA F3B598','Sans',15,500,96,1.35,3.4,1.65,1.9,[7,5],'outline','round',1.6,0.25]
]
export const themes=rows.map(([id,name,en,colors,face,size,weight,diameter,stroke,strong,normal,apart,dash,selection,cap,leading,tracking])=>{
 const [paper,accent,linked,other,ink,border,line,split]=colors.split(' ').map(h=>'#'+h)
 return {id,name,en,colors:{paper,accent,linked,other,ink,border,line,split,selectedText:id==='night'?'#142437':'#FFFFFF'},
 circle:{diameter,stroke,selection,ringGap:4,ringWidth:1.25,optionalDash:[3,4],padding:8},
 lines:{strong,normal,apart,dash,cap,route:'straight-or-clearance-arc',arrow:false},
 type:{family:faces[face][1],display:faces[face][0],size,weight,selectedWeight:Math.min(weight+100,700),tracking,leading,title:size+3,value:13,legend:12,number:id==='wine'||id==='ochre'?'Georgia,serif':'"Segoe UI",Arial,sans-serif'},
 area:{largestRadius:62,unknownRadius:17,unknownDash:[3,4]},layout:{width:480,height:474,margin:16,minGap:12}}
})

export const theme=p=>themes.find(t=>t.id===p.preset)||themes[0]
