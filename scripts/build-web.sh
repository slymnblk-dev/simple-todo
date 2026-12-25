#!/bin/sh
# Builds the desktop version (web app) into web/, ready to put online
set -e
npx expo export --clear --platform web --output-dir web
cd web
# hosting tools skip folders called node_modules, and the fonts live in one: rename it, also inside the code
mv assets/node_modules assets/lib
sed -i 's#/assets/node_modules/#/assets/lib/#g' _expo/static/js/web/*.js
