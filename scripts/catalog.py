import json
D="2026-12-16"
SRC={"Anthropic":"https://platform.claude.com/docs/en/about-claude/pricing",
"OpenAI":"https://developers.openai.com/api/docs/pricing",
"Google":"https://ai.google.dev/gemini-api/docs/pricing",
"DeepSeek":"https://api-docs.deepseek.com/quick_start/pricing",
"xAI":"https://docs.x.ai/developers/pricing",
"Mistral":"https://docs.mistral.ai/inference/pricing.md"}
def r(i,o,c=None): return {"input":i,"output":o,"cachedInput":c}
def m(id,p,name,desc,base,ctx=None,out=None,caps=None,batch=None,tier=None,notes=(),**kw):
    x={"id":id,"provider":p,"name":name,"description":desc,"inputPricePerMillion":base["input"],
    "outputPricePerMillion":base["output"],"cachedInputPricePerMillion":base["cachedInput"],"contextWindow":ctx,
    "maxOutputTokens":out,"maxInputTokens":None,"contextMode":"combined",
    "capabilities":{"vision":None,"tools":None,"structuredOutput":None,**(caps or {})},"supportedTasks":[],
    "qualityScore":None,"speedScore":None,"scoringMethodology":None,"pricingSource":SRC[p],"pricingVerifiedAt":D,
    "pricingStatus":"verified","batch":batch,"longContext":tier,"priceChanges":[],"pricingNotes":list(notes),"isActive":True}
    x.update(kw); return x
def tier(th,base,batch=None,incl=False): return {"threshold":th,"inclusive":incl,"rates":base,"batch":batch}
AC="Cache-write charges (1.25x input for 5 minutes) are not included."
OC="Cache-write charges are not included. Regional processing adds 10%."
GC="Context-cache storage fees are not included."
DC="Peak rates shown. Off-peak rates are half (all times outside 01:00-04:00 and 06:00-10:00 UTC on weekdays)."
MC="The official page lists no batch rate or context limit."
MX="The official pricing page lists no maximum output."
vt={"vision":True,"tools":True}
M=[
m("claude-fable-5-2","Anthropic","Claude Fable 5.2","Anthropic's Fable-class model.",r(8,40,.2),1000000,None,{"tools":None},r(4,20,None),notes=[AC]),
m("claude-opus-5-5","Anthropic","Claude Opus 5.5","For long-running agentic coding and knowledge work.",r(4,20,.2),1000000,128000,vt,r(2,10,None),notes=[AC]),
m("claude-sonnet-5-5","Anthropic","Claude Sonnet 5.5","Mid-tier Claude model.",r(2,10,.1),1000000,128000,{"tools":True},r(1,5,None),notes=[AC]),
m("claude-haiku-5-5","Anthropic","Claude Haiku 5.5","For high-volume, latency-sensitive work such as classification and extraction.",r(.1,.5,.01),1000000,128000,{"tools":True},r(.05,.25,None),tier(100000,r(.5,2.5,.05),r(.25,1.25,None)),notes=[AC,"Prompts over 100,000 tokens pay higher rates on the whole request."]),
m("claude-haiku-4-5","Anthropic","Claude Haiku 4.5","Previous Haiku generation.",r(1,5,.1),200000,64000,{"tools":True},r(.5,2.5,None),notes=[AC]),
m("gpt-6.3-astra","OpenAI","GPT-6.3 Astra","OpenAI flagship for complex reasoning and coding.",r(8,40,.4),None,None,{"vision":True},r(4,20,.2),tier(272000,r(16,60,.8),r(8,30,.4)),notes=[OC]),
m("gpt-6.2-sol","OpenAI","GPT-6.2 Sol","Balances intelligence and cost.",r(2,10,.1),1050000,128000,{"vision":True},r(1,5,.05),tier(272000,r(4,15,.2),r(2,7.5,.1)),notes=[OC]),
m("gpt-6.1-sol","OpenAI","GPT-6.1 Sol","For complex coding and professional work.",r(2,10,.1),1050000,128000,vt,r(1,5,.05),tier(272000,r(4,15,.2),r(2,7.5,.1)),notes=[OC,"Tool calling requires the Responses API."]),
m("gpt-6.1-terra","OpenAI","GPT-6.1 Terra","Mid-priced GPT-6.1 model.",r(1,5,.05),None,None,{"vision":True},r(.5,2.5,.025),tier(272000,r(2,7.5,.1),r(1,3.75,.05)),notes=[OC]),
m("gpt-6-luna","OpenAI","GPT-6 Luna","For focused, high-volume tasks.",r(.1,.5,.01),1050000,128000,{"vision":True},r(.05,.25,.005),tier(272000,r(.2,.75,.02),r(.1,.375,.01)),notes=[OC],maxInputTokens=922000),
m("gemini-3.8-flash","Google","Gemini 3.8 Flash","Flash model for software engineering and agent workflows.",r(.75,3.75,.075),1048576,65536,{"vision":True},r(.375,1.875,.0375),notes=[GC,"Introductory price. Doubles on 2027-01-01.","Source copy may lag the live page."],contextMode="input",
  priceChanges=[{"from":"2027-01-01","rates":r(1.5,7.5,.15),"batch":r(.75,3.75,.075)}]),
m("gemini-3.1-pro-preview","Google","Gemini 3.1 Pro Preview","Preview Pro model.",r(2,12,.2),None,None,{"vision":None},r(1,6,.2),tier(200000,r(4,18,.4),r(2,9,.4)),notes=[GC,"Preview model."]),
m("gemini-3.5-flash-lite","Google","Gemini 3.5 Flash-Lite","Low-cost Flash-Lite model.",r(.3,2.5,.03),None,None,{"vision":True},r(.15,1.25,.02),notes=[GC]),
m("gemini-3.1-flash-lite","Google","Gemini 3.1 Flash-Lite","For high-volume agent tasks, translation and data processing.",r(.25,1.5,.025),None,None,{"vision":True},r(.125,.75,.0125),notes=[GC,"Text, image and video rate."]),
m("gemini-2.5-flash-lite","Google","Gemini 2.5 Flash-Lite","Older low-cost model.",r(.1,.4,.01),None,None,{"vision":True},r(.05,.2,.01),notes=[GC,"Text, image and video rate."]),
m("gemini-4-argon","Google","Gemini 4 Argon","Marked deprecated on Google's model page, so it is never recommended.",r(4,20,.2),1048576,65536,{"vision":True},r(2,10,.1),isActive=False,notes=[GC]),
m("deepseek-flash","DeepSeek","DeepSeek V4.1 Flash","DeepSeek's low-cost model with thinking and non-thinking modes.",r(.3,1.2,.006),1000000,384000,{"vision":True,"tools":True,"structuredOutput":True},notes=[DC]),
m("deepseek-v4-pro","DeepSeek","DeepSeek V4 Pro","DeepSeek's larger model.",r(1.32,3.96,.044),1000000,384000,{"vision":False,"tools":True,"structuredOutput":True},notes=[DC]),
m("grok-4.7","xAI","Grok 4.7","xAI Grok model.",r(2,6,.5),500000,None,batch=r(1.6,4.8,.4),tier=tier(200000,r(4,12,1),r(3.2,9.6,.8),True),notes=[MX]),
m("grok-4.3","xAI","Grok 4.3","Lower-priced Grok model with a 1M context.",r(1.25,2.5,.2),1000000,None,batch=r(1,2,.16),tier=tier(200000,r(2.5,5,.4),r(2,4,.32),True),notes=[MX]),
m("mistral-large-4","Mistral","Mistral Large 4","Mistral's large model.",r(.7,2.1,.07),notes=[MC,"Some third-party sites quote different rates."]),
m("mistral-small-4","Mistral","Mistral Small 4","Low-cost Mistral model.",r(.15,.6),notes=[MC]),
m("ministral-3-8b","Mistral","Ministral 3 8B","Small model for simple high-volume work.",r(.15,.15),notes=[MC]),
m("ministral-3-3b","Mistral","Ministral 3 3B","Smallest Ministral model.",r(.1,.1),notes=[MC]),
]
json.dump({"version":"2026-12-16.1","verifiedAt":D,"models":M},open("src/data/models.json","w"),indent=1)
print(len(M))
