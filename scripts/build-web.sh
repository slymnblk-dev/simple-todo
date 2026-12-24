#!/bin/sh
# Builds the desktop version (web app) into web/, ready to put online
set -e
npx expo export --clear --platform web --output-dir web
cd web
# hosting tools skip folders called node_modules, and the fonts live in one: rename it, also inside the code
mv assets/node_modules assets/lib
old=$(ls _expo/static/js/web/index-*.js)
sed 's#/assets/node_modules/#/assets/lib/#g' "$old" > new.js
new="_expo/static/js/web/index-$(sha1sum new.js | cut -c1-20).js"
rm "$old"; mv new.js "$new"
sed -i "s#$old#$new#" index.html
