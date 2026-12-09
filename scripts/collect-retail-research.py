"""Collect a bounded, factual retail research sample from public VkusVill pages.
Never bypass access controls; obey robots, stop on blocks, no publication to runtime.
The resulting dataset requires redistribution approval before release.
"""
import argparse, json, re, time, urllib.request, urllib.error, urllib.robotparser, urllib.parse, xml.etree.ElementTree as ET
from html.parser import HTMLParser
from pathlib import Path
from collections import Counter
from datetime import datetime,timezone
HOST="vkusvill.ru"
AGENT="SytoCatalogResearch/1.0"
def allowed_url(url):
 p=urllib.parse.urlsplit(url)
 return p.scheme=="https" and p.hostname==HOST and not p.username and not p.password and not p.query and not p.fragment
class NoRedirect(urllib.request.HTTPRedirectHandler):
 def redirect_request(self,req,fp,code,msg,headers,newurl):
  if not allowed_url(newurl):raise ValueError("Unexpected redirect")
  return super().redirect_request(req,fp,code,msg,headers,newurl)
opener=urllib.request.build_opener(NoRedirect())
def fetch(url):
 if not allowed_url(url):raise ValueError("Unexpected URL")
 with opener.open(urllib.request.Request(url,headers={"User-Agent":AGENT,"Accept":"text/html,application/xml,text/xml,*/*"}),timeout=25) as response:
  if not allowed_url(response.geturl()):raise ValueError("Unexpected response URL")
  data=response.read(10_000_001)
  if len(data)>10_000_000:raise ValueError("Response too large")
  return data.decode("utf-8",errors="replace")
class Page(HTMLParser):
 def __init__(self):
  super().__init__();self.parts=[];self.skip=0;self.h1=False;self.title=[]
 def handle_starttag(self,tag,attrs):
  if tag in ("script","style","noscript"):self.skip+=1
  if tag=="h1":self.h1=True
  if tag in ("div","p","h1","h2","h3","h4","li","br","section"):self.parts.append("\n")
 def handle_endtag(self,tag):
  if tag in ("script","style","noscript"):self.skip=max(0,self.skip-1)
  if tag=="h1":self.h1=False
  if tag in ("div","p","h1","h2","h3","h4","li","section"):self.parts.append("\n")
 def handle_data(self,data):
  if self.skip:return
  self.parts.append(data)
  if self.h1:self.title.append(data)
def parse_page(html,url):
 page=Page();page.feed(html)
 name=" ".join(" ".join(page.title).split())
 if not 3<=len(name)<=120:return None,"name"
 text=re.sub(r"\s+"," "," ".join(page.parts))
 pattern=r"Пищевая ценность на\s+100\s*(грамм(?:ов)?|г|мл|миллилитров)\s+"
 matches=list(re.finditer(pattern,text,re.I))
 if not matches:return None,"basis"
 if len(matches)!=1:return None,"ambiguous"
 m=matches[0];tail=text[m.end():m.end()+500]
 vals=re.match(r"(\d+(?:[.,]\d+)?)\s*Ккал\s*(\d+(?:[.,]\d+)?)\s*Белки(?:,\s*г)?\s*(\d+(?:[.,]\d+)?)\s*Жиры(?:,\s*г)?\s*(\d+(?:[.,]\d+)?)\s*Углеводы",tail,re.I)
 if not vals:return None,"nutrition"
 if re.search(r"Пищевая ценность по производител|Пищевая ценность на\s+100",tail[vals.end():],re.I):return None,"ambiguous"
 k,p,f,c=(float(v.replace(",",".")) for v in vals.groups())
 if not 0<=k<=1000 or any(not 0<=v<=100 for v in (p,f,c)) or p+f+c>105:return None,"range"
 if abs(k-(4*p+9*f+4*c))>max(35,k*.35):return None,"energy"
 sku=re.search(r"-(\d+)/?$",urllib.parse.urlsplit(url).path)
 if not sku:return None,"sku"
 return {"retailer":"ВкусВилл","retailerId":sku[1],"name":name,"brand":None,"sourceUrl":url,"basis":"100ml" if m[1] in ("мл","миллилитров") else "100g","kcal":k,"protein":p,"fat":f,"carbs":c,"status":"retail-page; manufacturer and GTIN not verified"},None
def main():
 ap=argparse.ArgumentParser();ap.add_argument("output",type=Path);ap.add_argument("--limit",type=int,default=200);a=ap.parse_args()
 if not 1<=a.limit<=500:raise ValueError("Research limit")
 robots=urllib.robotparser.RobotFileParser();robots.parse(fetch("https://vkusvill.ru/robots.txt").splitlines())
 delay=max(2,robots.crawl_delay(AGENT) or robots.crawl_delay("*") or 2)
 def read(url):
  if not robots.can_fetch(AGENT,url):raise ValueError("Robots disallows URL")
  time.sleep(delay)
  return fetch(url)
 queue=robots.site_maps() or ["https://vkusvill.ru/sitemap.xml"];seen=set();products=set()
 while queue and len(seen)<100 and len(products)<50000:
  url=queue.pop(0)
  if url in seen or not allowed_url(url):continue
  seen.add(url)
  root=ET.fromstring(read(url))
  for node in root.findall(".//{*}loc"):
   loc=(node.text or "").strip()
   if not allowed_url(loc):continue
   if root.tag.endswith("sitemapindex"):queue.append(loc)
   elif re.fullmatch(r"/goods/[^/]+-\d+/?",urllib.parse.urlsplit(loc).path):products.add(loc)
 rows=[];skipped=Counter();scanned=0;blocked=None
 # Deterministic, dispersed sample across the catalogue, not first alphabetic group.
 urls=sorted(products)
 import random
 random.Random(20261209).shuffle(urls)
 for url in urls[:a.limit]:
  scanned+=1
  try:
   row,reason=parse_page(read(url),url)
   if row:rows.append(row)
   else:skipped[reason]+=1
  except urllib.error.HTTPError as e:
   if e.code in (401,403,429):blocked=e.code;break
   skipped["http-"+str(e.code)]+=1
  except (ValueError,TimeoutError,urllib.error.URLError):skipped["fetch"]+=1
  if skipped["fetch"]>=5:break
 report={"version":1,"status":"research-only; redistribution rights unconfirmed; not app data","date":datetime.now(timezone.utc).isoformat(),"discovered":len(products),"scanned":scanned,"accepted":len(rows),"skipped":dict(skipped),"blocked":blocked,"products":rows}
 a.output.parent.mkdir(parents=True,exist_ok=True);a.output.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf-8")
 print(json.dumps({k:v for k,v in report.items() if k!="products"},ensure_ascii=False))
if __name__=="__main__":main()
