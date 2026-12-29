from pptx import Presentation
from pptx.util import Emu, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE
from PIL import Image
P='/home/user/vector-call-assist/prempan-v3/public/'
NIGHT,PAPER,SOD,RUST,FOGD,FOGL,CARD,LINEL='0B1322','F5F7FA','FF7A1A','A8460C','B4C0CF','4A5668','131F33','D3DAE3'
U=6350
def E(px): return Emu(int(px*U))
prs=Presentation(); prs.slide_width=E(1920); prs.slide_height=E(1080)
blank=prs.slide_layouts[6]
FONT='Manrope'
def rgb(h): return RGBColor.from_string(h)
def new(bg):
    s=prs.slides.add_slide(blank); f=s.background.fill; f.solid(); f.fore_color.rgb=rgb(bg); return s
def rect(s,x,y,w,h,fill,line=None):
    r=s.shapes.add_shape(MSO_SHAPE.RECTANGLE,E(x),E(y),E(w),E(h)); r.fill.solid(); r.fill.fore_color.rgb=rgb(fill)
    r.line.fill.background(); r.shadow.inherit=False; return r
def text(s,x,y,w,h,runs,size=24,color=NIGHT,bold=False,anchor=MSO_ANCHOR.TOP,ls=1.3,spacing=None):
    tb=s.shapes.add_textbox(E(x),E(y),E(w),E(h)); tf=tb.text_frame; tf.word_wrap=True
    tf.margin_left=tf.margin_right=tf.margin_top=tf.margin_bottom=0; tf.vertical_anchor=anchor
    if isinstance(runs,str): runs=[runs]
    for i,para in enumerate(runs):
        p=tf.paragraphs[0] if i==0 else tf.add_paragraph(); p.line_spacing=ls
        parts=para if isinstance(para,list) else [(para,color,bold)]
        for t,c,b in parts:
            r=p.add_run(); r.text=t; f=r.font; f.name=FONT; f.size=Pt(size/2); f.color.rgb=rgb(c); f.bold=b
            if spacing: f._element.set('spc',str(spacing))
    return tb
def img(s,file,x,y,w,h,pos=(0.5,0.5)):
    im=Image.open(P+file); iw,ih=im.size; tr=w/h; ir=iw/ih
    pic=s.shapes.add_picture(P+file,E(x),E(y),E(w),E(h))
    if ir>tr:
        keep=tr/ir; cut=1-keep; pic.crop_left=cut*pos[0]; pic.crop_right=cut*(1-pos[0])
    else:
        keep=ir/tr; cut=1-keep; pic.crop_top=cut*pos[1]; pic.crop_bottom=cut*(1-pos[1])
    return pic
def h2(s,t,color,w=1500): text(s,128,128,w,160,t,64,color,True,ls=1.05)
def notes(s,t): s.notes_slide.notes_text_frame.text=t

# 1 cover
s=new(NIGHT); img(s,'hero/poster.jpg',0,0,1920,1080)
sc=s.shapes.add_shape(MSO_SHAPE.RECTANGLE,0,0,E(1920),E(1080)); sc.line.fill.background()
sc.fill.gradient(); sc.fill.gradient_angle=0
st=sc.fill.gradient_stops; st[0].color.rgb=rgb(NIGHT); st[0].position=0.0; st[1].color.rgb=rgb(NIGHT); st[1].position=1.0
from lxml import etree
for i,a in ((0,'96000'),(1,'15000')):
    c=st[i].color._xFill if hasattr(st[i].color,'_xFill') else None
gs=sc.fill._xPr.find('.//{http://schemas.openxmlformats.org/drawingml/2006/main}gsLst')
alphas=['96000','20000']
for g,a in zip(gs,alphas):
    clr=g[0]; al=etree.SubElement(clr,'{http://schemas.openxmlformats.org/drawingml/2006/main}alpha'); al.set('val',a)
s.shapes.add_picture('/tmp/claude-0/s/106968881299/scratchpad/pptx/mark.png',E(128),E(116),E(56),E(56))
text(s,204,124,600,50,'PREMPAN',30,PAPER,True,spacing=900)
text(s,128,330,1050,400,'Warehousing and fulfilment for growing brands',112,PAPER,True,ls=0.98)
text(s,128,740,1000,120,'Storage, order fulfilment and distribution from Pune, for every channel you sell on.',36,'D6DEE8')
text(s,128,950,600,40,'prempan.com',24,SOD,True)
notes(s,'Introduce PREMPAN in one line: we run the warehouse so the brand can focus on selling.')

# 2 about
s=new(PAPER); h2(s,'One partner from the factory gate to your customer',NIGHT,1300)
text(s,128,330,1250,220,'PREMPAN stores your stock, picks and packs your orders, and ships them to distributors, marketplaces, quick commerce dark stores and customers. You focus on selling. We run the warehouse.',40,FOGL,ls=1.25)
rect(s,128,760,1664,2,NIGHT)
for i,(b,t) in enumerate([('Pune','Head office and warehouse in Dhayari'),('14 brands','Trust us with their stock, some since 2023'),('14 lakh','Orders and dispatches a month, approx.'),('[__] sq ft','Of storage space')]):
    x=128+i*416; text(s,x,792,390,70,b,56,NIGHT,True,ls=1.0); text(s,x,872,360,80,t,24,FOGL)
notes(s,'Fill in the warehouse size before sending.')

# 3 channels
s=new(NIGHT); h2(s,'Every channel served from one stock pool',PAPER)
cards=[('solutions/b2b.jpg','B2B fulfilment','Bulk orders to distributors, retailers and modern trade, packed and invoiced to order.'),
('solutions/ecom.jpg','Ecommerce fulfilment','Website and marketplace orders picked, packed and handed to couriers against each platform’s cut-off.'),
('solutions/qc.jpg','Quick commerce','Stock supplied to dark stores, and dark store operations run on the ground.'),
('solutions/cf.jpg','C&F services','Carrying and forwarding: stock received from the factory, invoiced and sent to distributors.')]
for i,(f,t,d) in enumerate(cards):
    x=128+i*424; rect(s,x,270,392,690,CARD); img(s,f,x,270,392,380)
    text(s,x+28,678,336,90,t,32,PAPER,True,ls=1.1); text(s,x+28,770,336,180,d,26,FOGD)

# 4 services
s=new(PAPER); h2(s,'What we handle for you',NIGHT)
svc=[('Storage','Shared or dedicated space, stored by SKU and batch'),('Pick and pack','Orders packed to your standard'),
('B2B fulfilment','Bulk orders to distributors and retailers'),('Returns handling','Checked, sorted and restocked'),
('Ecommerce fulfilment','Website and marketplace orders'),('Kitting and combos','Gift sets and combo packs assembled'),
('Quick commerce supply','Stock sent to dark stores'),('Batch and expiry control','Dispatched in expiry order'),
('C&F services','Receive, invoice and dispatch to distributors'),('Transport','Between factory, warehouse and buyers')]
for i,(t,d) in enumerate(svc):
    col,row=i%2,i//2; x=128+col*880; y=270+row*134
    rect(s,x,y,784,1,LINEL); text(s,x,y+28,360,90,t,34,NIGHT,True,ls=1.1); text(s,x+390,y+30,394,90,d,28,FOGL,ls=1.2)

# 5 process
s=new(NIGHT); h2(s,'How your stock moves through PREMPAN',PAPER)
steps=[('Receive','Unloaded, counted and checked against your invoice.'),('Store','Put away by SKU, batch and expiry.'),('Pick and pack','Orders picked and packed to your standard.'),('Dispatch','To couriers, dark stores and distributors.'),('Returns','Checked, sorted and put back into sellable stock.')]
for i,(t,d) in enumerate(steps):
    x=128+i*339; rect(s,x,270,307,3,SOD); text(s,x,300,307,70,str(i+1),64,SOD,True,ls=1.0)
    text(s,x,390,307,50,t,34,PAPER,True); text(s,x,440,300,140,d,26,FOGD)
img(s,'hero/poster.jpg',128,622,1664,330,(0.5,0.62))

# 6 brands
s=new(NIGHT); h2(s,'Brands across FMCG, beauty, food and pharma trust us with their stock',PAPER,1450)
B=['Zepto','Blinkit','Gharsoap','Idli Express','Androwash','WAAYU','SKNPOP','Milletology','Truth Be Told','Proads','ColorNow','Poppik','Avimee Herbal','BHS Pharma','Your brand next']
rect(s,128,344,1664,594,'2A3445')
for i,b in enumerate(B):
    c,r=i%5,i//5; x=129+c*332.6; y=345+r*197.6
    rect(s,x,y,331.6,196.6,CARD if b=='Your brand next' else NIGHT)
    if b in('Zepto','Blinkit'):
        text(s,x+28,y,290,196,[[(b,PAPER,True)],[('Dark stores',SOD,True)]],40,anchor=MSO_ANCHOR.MIDDLE,ls=1.1)
    else:
        text(s,x+28,y,290,196,b,32 if b=='Your brand next' else 40,SOD if b=='Your brand next' else PAPER,True,anchor=MSO_ANCHOR.MIDDLE,ls=1.05)
notes(s,'Case studies for every brand are on prempan.com/case-studies.')

# 7 dark stores
s=new(SOD)
text(s,128,300,880,300,'We run dark store operations for Zepto and Blinkit',64,NIGHT,True,ls=1.05)
text(s,128,590,860,220,'Since 2024, PREMPAN teams have handled storage, picking, returns and batch control inside quick commerce dark stores for both platforms.',36,NIGHT,ls=1.25)
img(s,'solutions/qc.jpg',1072,270,720,540)

# 8 industries
s=new(PAPER); h2(s,'Set up around what you sell',NIGHT)
ind=[('FMCG','High-volume B2B and C&F supply, dispatched batch by batch.','Gharsoap','solutions/b2b.jpg'),
('Beauty and personal care','Every shade and variant stored as its own SKU, glass packed to travel.','SKNPOP, Poppik, Proads, ColorNow, Truth Be Told, Avimee Herbal','solutions/ecom.jpg'),
('Food','Stored dry and dispatched in expiry order.','Milletology, Idli Express','warehouse/poster.jpg'),
('Pharma and health','Batch and expiry control, with C&F for distributor supply.','BHS Pharma, Androwash','solutions/cf.jpg')]
for i,(t,d,e,f) in enumerate(ind):
    x=128+i*428; rect(s,x,270,380,3,NIGHT); text(s,x,300,380,100,t,38,NIGHT,True,ls=1.1)
    text(s,x,400,380,140,d,28,FOGL,ls=1.25); text(s,x,545,380,120,e,26,RUST,True,ls=1.25); img(s,f,x,732,380,220)

# 9 why
s=new(NIGHT); h2(s,'Why brands move their stock to PREMPAN',PAPER)
text(s,128,265,600,40,'What brands came to us with',26,SOD,True); text(s,768,265,900,40,'What we run instead',26,SOD,True)
rows=[('Orders leaving late','Dispatch planned around every buyer’s and platform’s deadline'),('Crowded, untidy storage','A fixed place for every SKU, batch and expiry'),('Wrong items shipped','Picking by SKU and batch, so the right item goes out'),('A different partner per channel','One stock pool and one team for B2B, ecommerce, quick commerce and C&F')]
y=320
for p,f in rows:
    rect(s,128,y,1664,1,'2E3A4D'); text(s,128,y+34,600,110,p,38,PAPER,True,ls=1.2); text(s,768,y+34,1024,110,f,38,FOGD,ls=1.2); y+=160

# 10 start
s=new(PAPER); h2(s,'Getting started',NIGHT)
st4=[('Tell us what you sell','Your SKUs, monthly volumes and sales channels.'),('Visit the warehouse','See the Pune facility and meet the team.'),('Get a proposal','Space, services and pricing for your volumes.'),('Move your stock in','We receive, count and set up every SKU.')]
for i,(t,d) in enumerate(st4):
    x=128+i*424; rect(s,x,270,392,3,RUST); text(s,x,300,392,90,str(i+1),80,RUST,True,ls=1.0)
    text(s,x,410,392,110,t,40,NIGHT,True,ls=1.1); text(s,x,520,380,130,d,30,FOGL,ls=1.25)
rect(s,128,780,1664,172,'E9EDF2'); rect(s,128,780,6,172,RUST)
text(s,184,780,1580,172,[[('Email ',NIGHT,False),('support@prempan.com',RUST,True),(' or call ',NIGHT,False),('+91 93730 66982',RUST,True),(' to book a warehouse visit.',NIGHT,False)]],40,anchor=MSO_ANCHOR.MIDDLE)

# 11 contact
s=new(NIGHT); img(s,'closing/poster.jpg',1100,0,820,1080)
text(s,128,128,900,200,'Let’s talk about your stock',80,PAPER,True,ls=1.05)
info=[('Email','support@prempan.com'),('Phone','+91 93730 66982\n+91 98220 22099'),('Website','prempan.com'),('Warehouse','Shop 10, Amrut Kalash, Amba Mata Mandir Road, Dhayari, Pune 411041')]
for i,(h,v) in enumerate(info):
    x=128+(i%2)*450; y=560+(i//2)*200
    text(s,x,y,420,40,h,26,SOD,True); text(s,x,y+44,420,160,v.split('\n'),34,PAPER,ls=1.3)
prs.core_properties.title='PREMPAN: warehousing and fulfilment'
out='/home/user/vector-call-assist/prempan-v3/docs/PREMPAN-pitch-deck.pptx'; prs.save(out); print(out)
