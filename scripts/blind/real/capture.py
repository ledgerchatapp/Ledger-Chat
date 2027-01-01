"""The packets that leave each phone, from the kernel: time, experiment, phone, port, bytes. No contents. Needs root."""
import socket,struct,sys,time
out,end=sys.argv[1],float(sys.argv[2])
s=socket.socket(socket.AF_PACKET,socket.SOCK_RAW,socket.ntohs(0x0800)); s.bind(('lo',0)); s.setsockopt(socket.SOL_SOCKET,35,1); s.setsockopt(socket.SOL_SOCKET,socket.SO_RCVBUF,1<<26); s.settimeout(1)
ports={8790,8791,8890,8891}; f=open(out,'w',buffering=1<<20); n=0
while time.time()<end:
    try: d,anc,_,a=s.recvmsg(128,64)
    except socket.timeout: continue
    if a[2]==4 or d[23]!=6 or d[26]!=127 or d[28] not in (1,2): continue
    ihl=(d[14]&15)*4; tot=struct.unpack('!H',d[16:18])[0]; tcp=14+ihl; dp=struct.unpack('!H',d[tcp+2:tcp+4])[0]
    if dp not in ports: continue
    pay=tot-ihl-(d[tcp+12]>>4)*4
    if pay<=0: continue
    sec,ns=struct.unpack('qq',anc[0][2][:16]); f.write(f"{sec}.{ns:09d} {d[28]} {d[29]-1} {dp} {pay}\n"); n+=1
f.close(); print('packets',n)
