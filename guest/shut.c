/* shut PROGRAM [ARGS]: runs a program that can open no line to anybody.
 *
 * Whoever holds the mouse holds this program, so it gets no socket of any kind: not to the internet, not to our server's
 * way in, not to the machine's own command channel (vsock). All it needs was open before it began. Every child inherits this. */
#include <errno.h>
#include <linux/audit.h>
#include <linux/filter.h>
#include <linux/seccomp.h>
#include <stddef.h>
#include <stdio.h>
#include <sys/prctl.h>
#include <sys/syscall.h>
#include <unistd.h>

#define LOAD(field) BPF_STMT(BPF_LD | BPF_W | BPF_ABS, offsetof(struct seccomp_data, field))
#define IS(value, yes, no) BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, value, yes, no)
#define SAY(what) BPF_STMT(BPF_RET | BPF_K, what)
#define NO(e) SAY(SECCOMP_RET_ERRNO | (e))

int main(int argc, char **argv) {
  struct sock_filter rules[] = {
      LOAD(arch),
      IS(AUDIT_ARCH_X86_64, 1, 0),
      SAY(SECCOMP_RET_KILL_PROCESS), /* the old 32-bit door has other numbers */
      LOAD(nr),
      BPF_JUMP(BPF_JMP | BPF_JGE | BPF_K, 0x40000000, 0, 1), /* and so has x32 */
      NO(ENOSYS),
      IS(__NR_socket, 3, 0),
      IS(__NR_io_uring_setup, 3, 0), /* makes sockets without asking */
      IS(__NR_ptrace, 2, 0),
      SAY(SECCOMP_RET_ALLOW),
      NO(EAFNOSUPPORT),
      NO(EPERM),
  };
  struct sock_fprog all = {sizeof rules / sizeof *rules, rules};
  if (argc < 2) return 2;
  if (prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0) || prctl(PR_SET_SECCOMP, SECCOMP_MODE_FILTER, &all)) {
    perror("shut");
    return 1; /* never run it open */
  }
  execvp(argv[1], argv + 1);
  perror(argv[1]);
  return 127;
}
