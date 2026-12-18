"""Black-box smoke test for a local server with PORTAL_DEMO=true."""
import http.cookiejar
import json
import re
import urllib.error
import urllib.parse
import urllib.request
import sys

origin = 'http://127.0.0.1:' + str(int(sys.argv[1]) if len(sys.argv)>1 else 8000)
session = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
headers = {'Accept': 'application/json'}

def get(path):
    with session.open(origin + path) as response:
        page = response.read().decode()
        headers['X-CSRF-TOKEN'] = re.search('name="csrf-token" content="(.*?)"', page)[1]
        return json.loads(re.search('id="initial">(.*?)</script>', page)[1])

def post(path, params, expected=200, csrf=True):
    request = urllib.request.Request(origin + path, urllib.parse.urlencode(params).encode(),
        headers if csrf else {'Accept':'application/json'})
    try:
        with session.open(request) as response:
            assert response.status == expected
    except urllib.error.HTTPError as error:
        assert error.code == expected, (path, error.code, expected)

assert get('/')['screen'] == 'public'
assert get('/murid')['screen'] == 'login'
post('/sesi', {'mode':'demo'}, 419, csrf=False)
post('/sesi', {'mode':'demo'})
student = get('/murid')
assert student['role'] == 'demo' and student['lessons'] and student['courses']
assert 'password' not in student and 'activation' not in student
assert get('/admin')['screen'] == 'login'
post('/kelola/grade', {}, 403)
post('/keluar', {})
assert get('/murid')['screen'] == 'login'
print('OK HTTP, CSRF, demo, akses staf, logout')
