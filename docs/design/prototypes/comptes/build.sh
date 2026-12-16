cd "$(dirname "$0")"; mkdir -p out; cp before-comptes.jpg out/
{ cat head.html app.css cpt.css page.css body.html app.js; echo '</script></body></html>'; } > out/index.html
