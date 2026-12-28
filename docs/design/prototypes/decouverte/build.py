import re,pathlib
S=pathlib.Path(__file__).resolve().parent; R=S.parent
src=(R/"home/index.html").read_text().split("\n")
css="\n".join(src[8:129]+src[143:144]+src[145:150])   # Home's own parts, unchanged
page="\n".join(l for l in src[130:170] if re.match(r"\.(band|hero|lead|ctl|pills|note|deskwrap)|#phone|table\.t|\.tint|@media\(max-width:(940|640|374)|\.t thead|code|td\.sev",l))
body=(S/"body.html").read_text(); js=(S/"app.js").read_text(); own=(S/"tour.css").read_text()
names=set(re.findall(r"ic\('(\w+)'\)",js))|{"cottage","shopping_cart","local_bar","flight","payments","account_balance","savings","restaurant","request_quote","bolt","smartphone","directions_car","shield","home","receipt_long","edit_note","account_balance_wallet","event_repeat","subscriptions","sell","search","calendar_month","bar_chart","checklist","key","devices","download","shopping_bag","add"}
icons=",".join(sorted(names))
desk='<section class="band"><div class="in"><h2>On a computer, the same tour in one column</h2><p>Same gestures with a mouse or the keyboard. Pointing at + is enough to show <span lang="fr">Tester un achat</span>.</p><div class="deskwrap"><div id="desk" class="app" lang="fr" role="group" aria-label="Pocket on a computer"></div></div></div></section>\n'
body=body.replace('<section class="band tint"><div class="in"><h2>Setup goes',desk+'<section class="band tint"><div class="in"><h2>Setup goes')
head=f'''<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Pocket onboarding</title>
<meta name="claude:search" content="Playable onboarding for Pocket, a French personal budget app. Five hands-on gestures on an example month, a four-step setup, the first day on Home and a list of every feature. Blue pocket, yellow highlighter, pastel bars. Also a UI prototype, product tour and first-run tutorial.">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Google+Sans+Flex:opsz,slnt,wdth,wght,ROND@6..144,-10..0,25..151,1..1000,0..100&display=swap">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@24,400,0..1,0&icon_names={icons}&display=block">
<style>
'''
(R/"decouverte/index.html").write_text(head+css+"\n"+page+"\n"+own+"</style></head><body>\n"+body+"<script>\n"+js+"</script></body></html>\n")
print(len(head+css+page+own+body+js))
