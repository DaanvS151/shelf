#!/bin/sh
# go.sh <name> "a,b" "c,d" ...: bundle, draw these, and sheets s1.jpg, s2.jpg ... of two pop-ups each
cd /home/user/popup/w1; ./bundle.sh; n=$1; shift; all=""; for g in "$@"; do all="$all,$g"; done
timeout 280 ./draw.sh $n "${all#,}"; i=0
for g in "$@"; do i=$((i+1)); /home/claude/shelf/backend/.venv/bin/python sheet.py $n s$i.jpg "$g"; done
