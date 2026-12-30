// One board per worker. Only the live digits change; a move is its tight bounding box.
using U = unsigned;
using B = unsigned char;
using S = unsigned short;
constexpr int L=24, N=L*L, DEPTH=N/2, MAXMOVES=L*L*(L+1)/2;
struct Move { B y,x,b,r; };
struct Path { Move m[DEPTH]; int len, score; };
struct Option { Move m; int key; };
struct State {
    B v[N];
    U live[L];
    int cnt[10], gone;
};
static int h,w,limit,total;
static State root, board;
static Path path,best;
static U seed, nodes;
static B input[N];
extern "C" __attribute__((import_module("env"),import_name("progress"))) int progress(int score,int bound,int length,U expanded,int phase);
#define EXPORT(fn) extern "C" __attribute__((export_name(#fn)))
EXPORT(data) B *data(){return input;}
EXPORT(route) Move *route(){return best.m;}
static U randomNum(){
    seed ^= seed<<13; seed ^= seed>>17; seed ^= seed<<5;
    return seed;
}
static int min(int a,int b){return a<b?a:b;}
static int max(int a,int b){return a>b?a:b;}
static U cols(int a,int b){return (2u<<b)-(1u<<a);}
static int boxId(Move m){return (m.y*L+m.x)*N + m.b*L+m.r;}
static B asleep[N*N];
template<bool exact>
static int listMoves(Option *out){
    int n=0;
    for(int t=0;t<h;++t){
        if(!board.live[t])continue;
        int sums[L]={}; U occupied=0;
        for(int b=t;b<h;++b){
            if(!board.live[b])continue;
            occupied|=board.live[b];
            for(U p=board.live[b];p;p&=p-1){
                int j=__builtin_ctz(p); sums[j]+=board.v[b*L+j];
            }
            U heads=occupied;
            int sum=0;
            for(U p=occupied;p;p&=p-1){
                int r=__builtin_ctz(p);
                sum+=sums[r];
                while(sum>10){
                    sum-=sums[__builtin_ctz(heads)];heads&=heads-1;
                }
                if(sum!=10)continue;
                int l=__builtin_ctz(heads);
                U mask=cols(l,r);
                if(!(board.live[t]&mask) || !(board.live[b]&mask))continue;
                Move m={(B)t,(B)l,(B)b,(B)r};
                if(exact && asleep[boxId(m)])continue;
                out[n++].m=m;
            }
        }
    }
    ++nodes; return n;
}
static int sumBox(Move m){
    int s=0; U mask=cols(m.x,m.r);
    for(int y=m.y;y<=m.b;y++)
        for(U p=board.live[y]&mask;p;p&=p-1)
            s+=board.v[y*L+__builtin_ctz(p)];
    return s;
}
static void take(Move m){
    U mask=cols(m.x,m.r);
    for(int i=m.y;i<=m.b;++i){
        for(U p=board.live[i]&mask;p;p&=p-1){
            B &v=board.v[i*L+__builtin_ctz(p)];
            board.cnt[v]--;board.gone++;v=0;
        }
        board.live[i]&=~mask;
    }
    path.m[path.len++]=m;
}
static void remember(){
    if(board.gone>best.score){
        path.score=board.gone;best=path;
    }
}
// Each row gives weights w[1..9] and denominator d. For all groups summing
// to ten, sum(w) >= d * group size. Nonnegative weights bound disjoint moves.
static constexpr int weights[][10]={
{2,2,2,2,1,0,0,0,0,1},{2,3,2,0,1,2,0,0,0,1},{4,6,3,0,2,4,1,0,0,2},
{4,4,4,1,2,3,0,0,0,2},{8,8,5,2,4,6,3,0,0,4},{2,1,1,1,1,1,1,1,0,1},
{4,3,4,4,2,0,0,1,0,2},{2,1,2,1,1,1,0,1,0,1},{3,4,4,1,2,3,0,0,1,2},
{6,8,5,2,4,6,3,0,2,4},{1,1,1,1,1,1,1,1,1,1},{5,4,1,4,2,0,3,0,0,2},
{5,3,1,4,2,0,3,1,0,2},{2,2,1,2,1,0,1,0,0,1},{6,6,2,5,3,1,4,0,0,3},
{6,4,2,5,3,1,4,2,0,3},{4,3,2,4,2,0,2,1,0,2},{3,3,4,4,2,0,0,1,1,2},
{4,5,6,2,3,4,0,1,2,3},{5,6,7,8,4,0,1,2,3,4},{3,4,4,4,2,0,0,0,1,2},
{3,4,3,4,2,0,1,0,1,2},{9,12,5,8,6,4,7,0,3,6},{4,5,6,6,3,0,0,1,2,3},
{4,2,0,3,1,0,2,0,0,1}};
static int bound(const int *cnt){
    int ub=N;
    for(auto &wgt:weights){
        int a=0;
        for(int i=1;i<10;++i)a+=cnt[i]*wgt[i-1];
        ub=min(ub,a/wgt[9]);
    }
    return ub;
}
// Optimistically let already unlocked cells disappear individually.
// A cell still locked at the fixed point cannot be in any legal sequence.
static int geometry(){
    U freeCells[L]={};
    bool changed;
    do{
        changed=false;
        for(int t=0;t<h;++t){
            int locked[L]={}, opt[L]={};
            for(int b=t;b<h;++b){
                for(int j=0;j<w;++j){
                    int v=board.v[b*L+j];
                    if(freeCells[b]>>j&1) opt[j]|=1<<v;
                    else locked[j]+=v;
                }
                for(int x=0;x<w;++x){
                    int s=0,possible=1;
                    for(int r=x;r<w;++r){
                        s+=locked[r];
                        if(s>10)break;
                        // Unlimited copies are a relaxation and cannot exclude real moves.
                        for(U p=opt[r];p && possible!=2047;p&=p-1){
                            int v=__builtin_ctz(p);
                            for(int k=v;k<=10;k*=2)possible|=possible<<k;
                            possible&=2047;
                        }
                        if(s==0 || !(possible>>(10-s)&1))continue;
                        U mask=cols(x,r);
                        for(int i=t;i<=b;i++){
                            U f=board.live[i]&mask&~freeCells[i];
                            if(f){freeCells[i]|=f;changed=true;}
                        }
                    }
                }
            }
        }
    }while(changed);
    int cnt[10]={},sum=0,count=0;
    for(int i=0;i<h;++i){
        for(U p=freeCells[i];p;p&=p-1){
            int v=board.v[i*L+__builtin_ctz(p)];
            ++cnt[v];sum+=v;++count;
        }
    }
    return min(bound(cnt),count-(sum%10!=0));
}
// Diversify by retaining a feasible subsequence, then rebuilding its gaps.
static Option choices[MAXMOVES];
struct Candidate {
    Path seq;
    U live[L];
};
static Candidate pool[48];
static int poolSize;
static void updatePool(){
    int slot=poolSize;
    if(slot>=48){
        slot=randomNum()%48;
        for(int i=0;i<3;i++){
            int j=randomNum()%48;
            if(pool[j].seq.score<pool[slot].seq.score)slot=j;
        }
        int near=N+1;
        for(int i=0;i<48;++i){
            int d=0;
            for(int j=0;j<h;++j)d+=__builtin_popcount(pool[i].live[j]^board.live[j]);
            if(d<near){
                near=d;
                if(d<5)slot=i;
                if(!d)break;
            }
        }
        if(path.score<pool[slot].seq.score-(int)(randomNum()%4))return;
    } else poolSize++;
    pool[slot].seq=path;
    for(int j=0;j<h;++j)pool[slot].live[j]=board.live[j];
}
static void trial(int iteration){
    path.len=0;board=root;
    const Candidate &base=pool[poolSize?randomNum()%poolSize:0];
    int mode=randomNum()%8;
    if(poolSize && base.seq.len && iteration%37!=0){
        const Path &seq=(iteration%6==0)?best:base.seq;
        int pivot=randomNum()%seq.len;
        int p=randomNum()%5, radius=randomNum()%4;
        Move center=seq.m[pivot];
        for(int i=0;i<seq.len;++i){
            Move m=seq.m[i];
            if(mode==0 && i>=pivot)break;
            if(mode==1 && i==pivot)continue;
            if(mode>=2 && mode<=6 && max(center.y-m.b,m.y-center.b)<=radius && max(center.x-m.r,m.x-center.r)<=radius)continue;
            if(randomNum()%100<(mode==7?12:p))continue;
            if(sumBox(m)==10)take(m);
        }
    }
    int bonus=poolSize?(int)(randomNum()%24)-3:0;
    int fav=(int)(randomNum()%11)-3;
    int size=(int)(randomNum()%9)-4;
    while(true){
        int n=listMoves<false>(choices);
        if(!n)break;
        int high=-10000,index=0;
        for(int k=0;k<n;++k){
            Move m=choices[k].m;
            int count=0,top=0,fresh=0;
            for(int i=m.y;i<=m.b;++i){
                U p=board.live[i]&cols(m.x,m.r);
                fresh+=__builtin_popcount(base.live[i]&p);
                count+=__builtin_popcount(p);
                for(;p;p&=p-1)top=max(top,board.v[i*L+__builtin_ctz(p)]);
            }
            int score=(int)(randomNum()%26)+fresh*bonus+top*fav+count*size;
            if(score>high){high=score;index=k;}
        }
        take(choices[index].m);
    }
    path.score=board.gone;
    remember();updatePool();
}
static Option stack[DEPTH+1][MAXMOVES];
static U checkpoint;
static int report(int phase){
    checkpoint=nodes;
    return progress(best.score,limit,best.len,nodes,phase);
}
// If two moves can be performed in either order, their live digits are disjoint.
// A skipped sibling stays legal until touched. Forbid its box on this branch:
// after it is touched the box's sum drops below 10 forever.
static bool dfs(){
    if(board.gone+bound(board.cnt)<=best.score)return true;
    if(nodes-checkpoint>=1024 && report(1))return false;
    int depth=path.len;
    Option *moves=stack[depth];
    int n=listMoves<true>(moves);
    if(!n)return true;
    State parent=board;
    for(int j=0;j<n;++j){
        Move m=moves[j].m;
        take(m);
        int priority=(board.gone+bound(board.cnt))*32+board.gone-parent.gone;
        board=parent;path.len=depth;
        int k=j;
        while(k && moves[k-1].key<priority){moves[k]=moves[k-1];--k;}
        moves[k]={m,priority};
    }
    for(int j=0;j<n && best.score<limit;++j){
        if(moves[j].key/32<=best.score)break;
        Move m=moves[j].m;
        take(m);remember();
        if(best.score<limit && !dfs())return false;
        board=parent;path.len=depth;
        asleep[boxId(m)]=1;
    }
    for(int j=0;j<n;++j)asleep[boxId(moves[j].m)]=0;
    return true;
}
EXPORT(run) int run(int rows,int columns,U salt){
    if(rows<1 || columns<1 || rows>L || columns>L)return -1;
    h=min(rows,columns);w=max(rows,columns);
    best={};root={};path={};poolSize=0;
    __builtin_memset(asleep,0,sizeof(asleep));
    nodes=total=checkpoint=0;seed=0x99175u+salt;
    for(int i=0;i<h;i++)for(int j=0;j<w;j++){
        int v=input[rows<=columns?i*w+j:j*h+i];
        if(v>9)return -1;
        if(v){
            root.v[i*L+j]=v;root.live[i]|=1u<<j;root.cnt[v]++;++total;
            seed=seed*16777619u+v;
        }
    }
    board=root;
    limit=geometry();
    if(limit==0){report(2);return 1;}
    for(int i=0;;i++){
        trial(i);
        if(best.score>=limit){report(2);return 1;}
        if(total<=32 || (i==0 && !best.score))break;
        if(i<4 || nodes-checkpoint>=512 || (i&127)==127){
            int action=report(0);
            if(action==1)return 0;
            if(action==2)break;
        }
    }
    board=root;path.len=0;
    if(!dfs())return 0;
    limit=best.score;
    report(2);return 1;
}
