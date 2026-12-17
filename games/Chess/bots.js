import{legalMoves,playMove,isAttacked}from'./server.js';
export const BOTS=[
{id:'sprout',name:'David',level:'Easy',skill:1,style:'Just learning'},
{id:'pebble',name:'Alex',level:'Easy',skill:2,style:'A little unpredictable'},
{id:'miso',name:'John',level:'Easy',skill:3,style:'Likes simple moves'},
{id:'rookie',name:'Bobby',level:'Easy',skill:4,style:'Finding their footing'},
{id:'sage',name:'Maria',level:'Medium',skill:5,style:'Thinks a move ahead'},
{id:'fox',name:'James',level:'Medium',skill:6,style:'Looks for tactics'},
{id:'captain',name:'Olivia',level:'Medium',skill:7,style:'Plans a few moves'},
{id:'knight',name:'Sam',level:'Hard',skill:8,style:'Sharp and patient'},
{id:'velvet',name:'Nina',level:'Hard',skill:9,style:'Rarely misses a trick'},
{id:'atlas',name:'Ethan',level:'Hard',skill:10,style:'Brings the full force'},
{id:'chatgpt',name:'ChatGPT',level:'Hard',skill:8,rating:'???',avatarUrl:'uploads/ChatGPT_Logo.jpg',style:'May hallucinate a move'}
];
const VALUES={P:100,N:320,B:335,R:500,Q:900,K:0};
function allMoves(state){const out=[];for(let i=0;i<64;i++)if(state.board[i]?.[0]===state.turn)for(const move of legalMoves(state,i))out.push(move);return out;}
function evaluate(state,side){let score=0;for(let i=0;i<64;i++){const p=state.board[i];if(!p)continue;const color=p[0],type=p[1],row=i>>3,col=i&7,sign=color===side?1:-1;let value=VALUES[type];const center=3.5-(Math.abs(3.5-row)+Math.abs(3.5-col))/2;if(type==='P')value+=(color==='w'?6-row:row-1)*5+center*2;if(type==='N'||type==='B')value+=center*(type==='N'?9:4);if(type==='K'&&state.fullmove>10)value-=center*2;score+=sign*value;}return score;}
function ordered(state,moves){return moves.sort((a,b)=>moveOrder(state,b)-moveOrder(state,a));}
function moveOrder(s,m){const captured=s.board[m.to];return(captured?VALUES[captured[1]]*10:0)+(m.promotion?VALUES[m.promotion]:0);}
function minimax(state,depth,alpha,beta,botSide,ply){if(depth===0){const king=state.board.indexOf(state.turn+'K');if(isAttacked(state,king,state.turn==='w'?'b':'w')&&!allMoves(state).length)return state.turn===botSide?-100000+ply:100000-ply;return evaluate(state,botSide);}const moves=allMoves(state);if(!moves.length){const checked=isAttacked(state,state.board.indexOf(state.turn+'K'),state.turn==='w'?'b':'w');return checked?(state.turn===botSide?-100000+ply:100000-ply):0;}const maximizing=state.turn===botSide;let best=maximizing?-Infinity:Infinity;for(const move of ordered(state,moves)){const next=playMove(state,move.from,move.to,move.promotion||'Q');if(!next)continue;const value=minimax(next,depth-1,alpha,beta,botSide,ply+1);if(maximizing){best=Math.max(best,value);alpha=Math.max(alpha,best);}else{best=Math.min(best,value);beta=Math.min(beta,best);}if(beta<=alpha)break;}return best;}
export function chooseBotMove(state,bot){const moves=ordered(state,allMoves(state));if(!moves.length)return null;if(bot.skill<=2)return moves[Math.floor(Math.random()*moves.length)];const depth=bot.skill>=9?3:bot.skill>=5?2:1,side=state.turn,scored=[];let alpha=-Infinity;for(const move of moves){const next=playMove(state,move.from,move.to,move.promotion||'Q');if(!next)continue;const score=minimax(next,depth-1,alpha,Infinity,side,1);scored.push({move,score});alpha=Math.max(alpha,score);}scored.sort((a,b)=>b.score-a.score);const topCount=bot.skill<=3?8:bot.skill===4?5:bot.skill===5?5:bot.skill===6?3:bot.skill===7?2:bot.skill===8?2:bot.skill===9?2:1;const pool=scored.slice(0,Math.min(topCount,scored.length));return pool[Math.floor(Math.random()*pool.length)].move;}
