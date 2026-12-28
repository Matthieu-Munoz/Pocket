#!/bin/sh
# Home's own styles, then this prototype's parts, into one index.html.
set -e
python3 "$(dirname "$0")/build.py"
