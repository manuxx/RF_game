curl -i -X POST http://localhost:3000/join -d "nick=abcd"
curl -i -X POST http://localhost:3000/answer  -H "Cookie: ww_nick=abcd"  -d "answer=10000"