import React from 'react';

// The glass edge, frame and instrument face share the same sightline.
export function Canopy(){
 const edge='M-10 20 C245 14 436 86 720 86 S1195 14 1450 20';
 return <div className="canopy" aria-hidden="true">
 <svg className="canopy-frame" viewBox="0 0 1440 900" preserveAspectRatio="none">
 <defs>
 <linearGradient id="frame-alloy"><stop stopColor="#0d131e"/><stop offset=".54" stopColor="#353343"/><stop offset=".8" stopColor="#776572"/><stop offset=".94" stopColor="#ffdebb"/><stop offset="1" stopColor="#4a414d"/></linearGradient>
 <g id="frame-port">
 <path d="M0 0H142 Q44 12 27 125 C8 310 9 484 68 650 L0 689Z" fill="url(#frame-alloy)"/>
 <path d="M108 -4 Q30 16 21 117 Q-8 439 53 643" fill="none" stroke="#111923" strokeWidth="7"/>
 <path d="M108 0 Q38 10 23 119 Q-3 445 55 642" fill="none" stroke="#ffedd5" strokeOpacity=".6"/>
 </g></defs>
 <use href="#frame-port" transform="scale(.44 1)"/><use href="#frame-port" transform="translate(1440) scale(-.44 1)"/>
 </svg>
 <svg className="canopy-face" viewBox="0 0 1440 340" preserveAspectRatio="none">
 <defs>
 <linearGradient id="deck-face" x2="0" y2="1"><stop stopColor="#514551"/><stop offset=".24" stopColor="#333341"/><stop offset=".82" stopColor="#192633"/><stop offset="1" stopColor="#0c161e"/></linearGradient>
 <linearGradient id="deck-steel"><stop stopColor="#181c27"/><stop offset=".12" stopColor="#bd9888"/><stop offset=".34" stopColor="#564d5a"/><stop offset=".5" stopColor="#8c9793"/><stop offset=".66" stopColor="#564d5a"/><stop offset=".88" stopColor="#b99486"/><stop offset="1" stopColor="#171d27"/></linearGradient>
 <radialGradient id="deck-jade" cx=".5" cy="0" r=".69"><stop stopColor="#79efce" stopOpacity=".23"/><stop offset="1" stopColor="#193a3e" stopOpacity="0"/></radialGradient>
 <g id="port-wing">
 <path d="M-5 24 Q202 22 482 78 C525 90 524 257 564 280 L-5 274Z" fill="#ffffff" opacity=".025"/>
 <path d="M468 74 C527 87 504 258 569 283" fill="none" stroke="#101720" strokeWidth="6"/>
 <path d="M467 75 C523 88 501 258 568 285" fill="none" stroke="#eac1a1" strokeOpacity=".5" strokeWidth="1.5"/>
 <path d="M486 87 C527 122 519 247 573 279" fill="none" stroke="#eedad3" strokeOpacity=".3" strokeWidth="6" strokeDasharray="1 9"/>
 <path d="M0 274 Q375 264 612 291" stroke="#121a28" strokeWidth="5" fill="none"/>
 <path d="M0 272 Q375 262 612 289" stroke="#dac2ae" strokeOpacity=".4" fill="none"/>
 </g></defs>
 <path d={edge+' V345 H-10Z'} fill="url(#deck-face)"/>
 <path d={edge} stroke="#171e28" strokeWidth="35" fill="none"/>
 <path d={edge} stroke="url(#deck-steel)" strokeWidth="24" fill="none"/>
 <path d={edge} transform="translate(0 -11)" stroke="#ffdfc8" strokeWidth="2" fill="none"/>
 <path d={edge} transform="translate(0 3)" stroke="#111b25" strokeWidth="13" fill="none"/>
 <path d={edge} transform="translate(0 7)" stroke="#f8d0ac" strokeWidth="1.4" fill="none"/>
 <path d="M468 74Q720 110 972 74 L891 300H549Z" fill="url(#deck-jade)"/>
 <use href="#port-wing"/><use href="#port-wing" transform="translate(1440) scale(-1 1)"/>
 <path d="M565 82 Q720 102 875 82" stroke="#a9f5dc" strokeWidth="3" fill="none"/>
 <path d="M579 92 Q720 111 861 92" stroke="#c1fff0" strokeWidth="6" strokeDasharray="1 10" opacity=".7" fill="none"/>
 </svg></div>
}
