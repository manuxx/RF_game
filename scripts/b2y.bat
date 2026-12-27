curl -i -X POST http://localhost:3000/join -d "nick=abcd_xxx_xxx_xxx"
curl -i -X POST http://localhost:3000/answer  -H "Cookie: ww_nick=abcd_xxx_xxx_xxx"  -d "answer=1002"