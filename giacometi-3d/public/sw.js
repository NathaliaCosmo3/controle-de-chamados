'use strict';
const CACHE='giacometi-shell-v1';
const OFFLINE='/offline.html';
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll([OFFLINE,'/icons/icon-192.png','/icons/icon-512.png'])).then(()=>self.skipWaiting()));});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('giacometi-shell-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',event=>{const url=new URL(event.request.url);if(url.origin!==self.location.origin||event.request.method!=='GET'||event.request.mode!=='navigate')return;if(url.pathname.startsWith('/api/')||['/signin-with-chatgpt','/signout-with-chatgpt','/callback'].some(path=>url.pathname.startsWith(path)))return;event.respondWith(fetch(event.request).catch(async()=>{const page=await caches.match(OFFLINE);return page||new Response('Sem internet. Reconecte para abrir a Giacometi 3D.',{status:503,headers:{'Content-Type':'text/plain;charset=utf-8'}});}));});
