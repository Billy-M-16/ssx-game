# Rebuilds the three self-contained pages from these source files.
# Needs Node + esbuild:  npm i esbuild   then:  python3 build.py
import subprocess, re, os
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(here)
css = open(os.path.join(here, 'css/style.css'), encoding='utf-8').read()
for page, entry in [('index', 'js/index.js'), ('teacher', 'js/teacher.js'), ('student', 'js/student.js')]:
    js = subprocess.run(['npx', 'esbuild', os.path.join(here, entry), '--bundle', '--format=iife', '--target=es2020', '--log-level=error'],
                        capture_output=True, text=True, check=True, cwd=here).stdout
    js = js.replace('</script', '<\\/script')
    html = open(os.path.join(here, page + '.html'), encoding='utf-8').read()
    html = html.replace('<link rel="stylesheet" href="css/style.css">', '<style>\n' + css + '\n</style>')
    html = re.sub(r'<script type="module" src="[^"]+"></script>', lambda m: '<script src="config.js"></script>\n<script>\n' + js + '\n</script>', html)
    open(os.path.join(root, page + '.html'), 'w', encoding='utf-8').write(html)
    print('built', page + '.html')
