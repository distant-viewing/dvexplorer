Run from the top of the repository. The development files (`tests/`) and the
notes for editors (`README.md`, this file) are not uploaded.

```
rsync -avz --include='pages/*/text.md' --include='.htaccess' --exclude='.*' --exclude='tests' --exclude='*.md' \
  ./ taylorar@distantviewing.org:/home/taylorar/public_html/distantviewing/dvexplorer
```
