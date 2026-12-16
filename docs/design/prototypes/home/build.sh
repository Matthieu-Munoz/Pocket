# Joins the parts into index.html, the page to open.
cd "$(dirname "$0")"
{ cat head.html app.css page.css; [ -f measures.html ] && awk 'FNR==NR{m=m $0 "\n";next}{sub(/MEASURES/,m)}1' measures.html body.html || cat body.html; cat app.js; echo '</script></body></html>'; } > index.html
