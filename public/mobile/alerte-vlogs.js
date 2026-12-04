// Seules les notifications activées par la personne arrivent ici. Les vidéos se lisent dans la télécommande reliée.
// Une seule notification à l'écran (même « tag »), mais chaque nouvelle vidéo sonne de nouveau (« renotify ») : sans cela,
// la deuxième livraison remplaçait la première en silence.
self.addEventListener('push',e=>{
  e.waitUntil(self.registration.showNotification('Ton vlog est prêt',{
    body:'Ouvre le carnet pour regarder la vidéo et lire sa note.',icon:'/icone.png',tag:'derush-vlogs',renotify:true,timestamp:Date.now(),
  }));
});
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  e.waitUntil((async()=>{
    const pages=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    const page=pages.find(p=>new URL(p.url).origin===self.location.origin);
    if(page){await page.focus();page.postMessage({ouvrir:'vlogs'});}
    else await self.clients.openWindow('/?vlogs=1');
  })());
});
