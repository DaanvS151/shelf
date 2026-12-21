Rebuild the page after editing `template.html`:

```sh
python3 build_svg.py
python3 -c "s=open('template.html').read(); open('index.html','w').write(s.replace('__SVG__', open('bookcase.svg').read()))"
```
