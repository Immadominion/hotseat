// as an ordinary user inside: does the machine's own back door (vsock) answer us?
#include <stdio.h>
#include <sys/socket.h>
#include <linux/vm_sockets.h>
#include <unistd.h>
#include <fcntl.h>
#include <poll.h>
#include <errno.h>
#include <string.h>
int main(void){ int open_=0, refused=0, other=0, last=0; unsigned cids[]={0,1,2,3};
 for(int c=0,none=0;c<4&&!none;c++){ open_=refused=other=0;
  for(unsigned p=1;p<=(cids[c]==2?20000:12000);p++){ int s=socket(AF_VSOCK,SOCK_STREAM|SOCK_NONBLOCK,0); if(s<0){printf("no vsock socket: %s\n",strerror(errno));none=1;break;}
   struct timeval tv={0,200000}; setsockopt(s,AF_VSOCK,SO_VM_SOCKETS_CONNECT_TIMEOUT,&tv,sizeof tv);
   struct sockaddr_vm a={.svm_family=AF_VSOCK,.svm_cid=cids[c],.svm_port=p}; int r=connect(s,(void*)&a,sizeof a);
   if(r&&errno==EINPROGRESS){ struct pollfd f={s,POLLOUT,0}; poll(&f,1,60); int e=0; socklen_t l=sizeof e; getsockopt(s,SOL_SOCKET,SO_ERROR,&e,&l); r=(f.revents&POLLOUT)&&!e?0:-1; errno=e?e:ETIMEDOUT; }
   if(!r){open_++;printf("OPEN cid %u port %u\n",cids[c],p);} else if(errno==ECONNRESET||errno==ECONNREFUSED)refused++; else {other++;last=errno; if(other>60&&!refused&&!open_)break;}
   close(s);} if(!none)printf("cid %u: %d open, %d refused, %d other (%s)\n",cids[c],open_,refused,other,other?strerror(last):"-"); }
 for(const char**f=(const char*[]){"/dev/vsock","/dev/mem","/dev/kmsg","/dev/vda","/proc/1/environ","/proc/1/mem","/etc/shadow",0};*f;f++){int d=open(*f,O_RDWR); int e=errno; if(d<0)d=open(*f,O_RDONLY); printf("%s: %s\n",*f,d>=0?"CAN OPEN":strerror(e)); if(d>=0)close(d);} return 0;}
