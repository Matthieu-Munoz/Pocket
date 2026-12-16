cd "$(dirname "$0")"; mkdir -p out; cp before-phone.jpg out/
{ cat head.html app.css page.css; [ -f measures.html ] && awk 'FNR==NR{m=m $0 "\n";next}{sub(/MEASURES/,m)}1' measures.html body.html || cat body.html; cat app.js; echo '</script></body></html>'; } > out/index.html
