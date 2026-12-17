# Joins the parts into index.html, the page to open.
cd "$(dirname "$0")"
{ cat head.html app.css cpt.css plan.css rap.css abo.css page.css body.html app.js; echo '</script></body></html>'; } > index.html
