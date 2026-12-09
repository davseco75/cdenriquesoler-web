/* ============================================================
   Enrique Soler · App de la afición
   Lee los MISMOS /data/*.json que la web. Sin datos propios:
   se actualiza la web y la app se actualiza sola.
   ============================================================ */
'use strict';

var D = {};                      // datos cargados
var VIEW = 'inicio';             // ruta actual
var ARG = null;
var TICK = null;                 // temporizador de la cuenta atrás
var PINTADO = false;             // ¿ya se pintó alguna vista?
var EN_TRANSICION = false;       // hay una view-transition en curso
var CACHE_K = 'ces.datos.v1';
var main = document.getElementById('main');
var REDUCE = matchMedia('(prefers-reduced-motion:reduce)').matches;

/* ─── utilidades ─── */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g, function(c){
  return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
function h(a){ var o=a[0]; for(var i=1;i<arguments.length;i++) o+=(arguments[i]==null?'':arguments[i])+a[i]; return o; }
function $(id){ return document.getElementById(id); }
function num(v){ var n=parseFloat(String(v==null?'':v).replace(',','.')); return isNaN(n)?0:n; }
function buzz(ms){ try{ if(navigator.vibrate && !REDUCE) navigator.vibrate(ms||8); }catch(e){} }
function toast(t){
  var el=$('toast'); el.textContent=t; el.classList.add('show');
  clearTimeout(el._t); el._t=setTimeout(function(){ el.classList.remove('show'); },2400);
}
/* Somos "nosotros" si el nombre contiene enrique soler (compite como
   "Melilla Ciudad del Deporte Enrique Soler" por patrocinio). */
function esNuestro(n){ return /enrique soler/i.test(n||''); }
function siglas(n){
  var limpio=String(n||'').replace(/[·.]/g,' ').split(/\s+/)
    .filter(function(w){ return w.length>2 && !/^(club|de|del|la|el|los|las|cb|cd|cdbo)$/i.test(w); });
  return (limpio.slice(0,2).map(function(w){return w[0];}).join('')||'??').toUpperCase();
}
/* Color del escudo del rival: estable para cada nombre, pero dentro de
   una gama pizarra fría y desaturada. Así el naranja del club siempre
   destaca y ningún rival se pinta de un color de marca ajeno. */
function colorDe(n){
  var s=0; n=String(n||''); for(var i=0;i<n.length;i++) s=(s*31+n.charCodeAt(i))|0;
  s=Math.abs(s);
  return 'hsl('+(200+s%50)+' '+(14+s%12)+'% '+(26+s%10)+'%)';
}
var MES=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
var MESL=['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
var DIA=['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'];
/* "10/10/2026" → Date (a las 00:00 locales, o a la hora si viene) */
function fchDate(f,hora){
  var p=String(f||'').split('/'); if(p.length!==3) return null;
  var hh=(hora||'').split(':');
  return new Date(+p[2], +p[1]-1, +p[0], +(hh[0]||0), +(hh[1]||0), 0, 0);
}
function hoy0(){ var d=new Date(); d.setHours(0,0,0,0); return d; }

/* imagen con WebP y respaldo a jpg: si la webp falla, cae al jpg */
function img(ruta, alt, extra){
  if(!ruta) return '';
  var webp = ruta.replace(/\.(jpg|jpeg|png)$/i,'.webp');
  return h`<picture><source srcset="${esc('../'+webp)}" type="image/webp">
    <img src="${esc('../'+ruta)}" alt="${esc(alt||'')}" loading="lazy" decoding="async" ${extra||''}></picture>`;
}
/* Foto de acción del jugador a partir del cartel de la noticia:
   "galeria/renovacion-mario-gamez.jpg" → "galeria/mario-gamez-accion.jpg".
   Los carteles son verticales y se recortan fatal en una tarjeta ancha;
   las fotos de acción son horizontales y quedan de portada. Si no existe,
   el onerror cae al cartel de siempre. */
function accionDe(ruta){
  var m=/galeria\/(?:fichaje|renovacion)-(.+)\.(jpg|jpeg|png|webp)$/i.exec(ruta||'');
  return m ? 'galeria/'+m[1]+'-accion.jpg' : null;
}
function imgNoticia(n){
  var cartel=n.imagen; if(!cartel) return '';
  var acc=accionDe(cartel);
  if(!acc) return img(cartel, n.titulo);
  // cadena de respaldo: acción webp → acción jpg → cartel jpg
  return h`<img src="${esc('../'+acc.replace(/\.jpg$/,'.webp'))}" alt="${esc(n.titulo)}"
    loading="lazy" decoding="async" style="object-position:center 22%"
    onerror="if(!this.dataset.p){this.dataset.p=1;this.src='${esc('../'+acc)}'}else if(this.dataset.p==1){this.dataset.p=2;this.style.objectPosition='center top';this.src='${esc('../'+cartel)}'}">`;
}

/* ─── carga de datos (red primero, respaldo en caché) ─── */
var FICHEROS = ['plantilla','partidos','noticias','cantera','categorias','apoyo','tienda','cronicas'];
function cargar(){
  var prog=$('barProg'); prog.classList.add('go'); prog.style.width='35%';
  return Promise.all(FICHEROS.map(function(f){
    return fetch('../data/'+f+'.json',{cache:'no-cache'})
      .then(function(r){ if(!r.ok) throw 0; return r.json(); })
      .catch(function(){ return null; });
  })).then(function(res){
    // Copia guardada de la última vez que sí hubo red
    var guardado={};
    try{ guardado=JSON.parse(localStorage.getItem(CACHE_K)||'{}') || {}; }catch(e){}

    // Lo que ha llegado ahora manda; lo que no, se rellena con la copia.
    // Clave: se FUSIONA, nunca se reemplaza. Si una carga parcial (red
    // regular, o el service worker actualizándose) trajera 2 de 8
    // ficheros y guardáramos solo esos, nos comeríamos los otros 6 y la
    // app quedaría medio vacía sin cobertura.
    var d={}, nuevos=0;
    FICHEROS.forEach(function(f,i){
      if(res[i]){ d[f]=res[i]; nuevos++; }
      else if(guardado[f]){ d[f]=guardado[f]; }
    });
    if(nuevos){
      try{ localStorage.setItem(CACHE_K, JSON.stringify(d)); }catch(e){}
    }
    D=d;
    prog.style.width='100%';
    setTimeout(function(){ prog.classList.remove('go'); prog.style.width='0'; },380);
    return d;
  });
}

/* ─── derivados ─── */
function partidos(){ return (D.partidos&&D.partidos.partidos)||[]; }
function clasif(){ return (D.partidos&&D.partidos.clasificacion)||[]; }
function jugadores(){ return (D.plantilla&&D.plantilla.items)||[]; }
function staff(){ return (D.plantilla&&D.plantilla.staff)||[]; }
function noticias(){ return (D.noticias&&D.noticias.items)||[]; }

// Contrato FEB: marcador actual y compatibilidad con el formato antiguo.
function marcador(p){
  var r=p.resultado, a=typeof r==='string'?r.split(/\s*[-–]\s*/):r&&[r.local,r.visitante];
  return a&&a.length===2&&a.every(function(x){return x!==null&&x!==''&&Number.isFinite(Number(x));})?a.map(Number):null;
}
function resultadoTexto(p){var r=marcador(p);return r?r.join(' - '):'Resultado pendiente';}
function enCasa(p){return typeof p.casa==='boolean'?p.casa:/enrique soler/i.test(p.local||'');}
function fechaPartido(p){
  var f=/^(\d{2})\/(\d{2})\/(\d{4})$/.exec(p.fecha||'');
  if(!f)return null;
  var h=/^(\d{1,2}):(\d{2})$/.exec(p.hora||'');
  return new Date(+f[3],+f[2]-1,+f[1],h?+h[1]:23,h?+h[2]:59,h?0:59);
}
// Comparamos el horario oficial en la zona del club, también desde el extranjero.
function ahoraClub(){return new Date(new Date().toLocaleString('en-US',{timeZone:'Europe/Madrid'}));}
function esFuturo(p){var f=fechaPartido(p);return p.estado==='pendiente'&&!marcador(p)&&f&&f>=ahoraClub();}
function siguientes(ps){return ps.filter(esFuturo).sort(function(a,b){return fechaPartido(a)-fechaPartido(b);});}
function avisoPartido(p){var f=fechaPartido(p);return !marcador(p)&&f&&f<ahoraClub()?'Resultado pendiente':'Pendiente';}

function proximo(){return siguientes(partidos())[0]||null;}
function jugados(){ return partidos().filter(function(p){ return p.resultado; }); }
function lider(campo){
  var mejor=null, mx=-1;
  jugadores().forEach(function(p){
    var v=num(p[campo]);
    if(p.pj && v>mx){ mx=v; mejor=p; }
  });
  return mejor;
}

/* ─── calendario .ics ─── */
function icsEvento(p){
  var f=String(p.fecha||'').split('/'); if(f.length!==3) return null;
  var enCasaPartido=enCasa(p), fechas;
  if(p.hora){
    var hh=p.hora.split(':');
    var pad=function(n){ return ('0'+n).slice(-2); };
    var ini=f[2]+f[1]+f[0]+'T'+pad(hh[0])+pad(hh[1]||'00')+'00';
    var fin=f[2]+f[1]+f[0]+'T'+pad((+hh[0]+2)%24)+pad(hh[1]||'00')+'00';
    fechas=['DTSTART:'+ini,'DTEND:'+fin];
  }else{
    // Sin hora confirmada → evento de día completo. Mejor eso que
    // inventar una hora y que le suene al aficionado cuando no toca.
    var sig=new Date(+f[2],+f[1]-1,+f[0]+1);
    fechas=['DTSTART;VALUE=DATE:'+f[2]+f[1]+f[0],
            'DTEND;VALUE=DATE:'+sig.getFullYear()+('0'+(sig.getMonth()+1)).slice(-2)+('0'+sig.getDate()).slice(-2)];
  }
  return ['BEGIN:VEVENT','UID:ces-j'+p.jornada+'@cdenriquesoler.com']
    .concat(fechas).concat([
      'SUMMARY:'+p.local+' vs '+p.visitante,
      'LOCATION:'+(p.pabellon || (enCasaPartido?'Pabellón Guillermo García Pezzi, Melilla':'Por confirmar')),
      'DESCRIPTION:Jornada '+p.jornada+' · Tercera FEB Grupo D-A'+(p.hora?'':' · hora por confirmar'),
      'END:VEVENT']);
}
function bajarIcs(lista, nombre){
  var ev=[];
  lista.forEach(function(p){ var e=icsEvento(p); if(e) ev=ev.concat(e); });
  if(!ev.length){ toast('No hay fechas que añadir'); return; }
  var ics=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//CD Enrique Soler//App//ES','CALSCALE:GREGORIAN']
    .concat(ev).concat(['END:VCALENDAR']).join('\r\n');
  var a=document.createElement('a');
  a.href='data:text/calendar;charset=utf-8,'+encodeURIComponent(ics);
  a.download=nombre+'.ics'; document.body.appendChild(a); a.click(); a.remove();
  toast('Calendario descargado · ábrelo para añadirlo');
  buzz(14);
}
function mapa(p){
  var q = enCasa(p)
    ? 'Pabellón Guillermo García Pezzi, Melilla'
    : (p.pabellon || p.local);
  window.open('https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(q),'_blank','noopener');
}
function compartir(titulo, texto, url){
  url = url || 'https://cdenriquesoler-web.davidaserrafai.workers.dev/primer-equipo.html';
  if(navigator.share){
    navigator.share({title:titulo, text:texto, url:url}).catch(function(){});
  }else if(navigator.clipboard){
    navigator.clipboard.writeText(texto+' · '+url).then(function(){ toast('Copiado al portapapeles'); });
  }else{ toast('Comparte: '+url); }
}

/* ============================================================
   VISTAS
   ============================================================ */
var V = {};

/* ─── INICIO ─── */
V.inicio = function(){
  var px=proximo(), js=jugados(), casa=partidos().filter(function(p){ return enCasa(p); });
  var t=(D.plantilla&&D.plantilla.temporada)||'2026-27';
  var ap=D.apoyo||{};
  var nots=noticias();
  var dest=nots[0];

  main.innerHTML = h`
    <section class="hero">
      ${img('galeria/2026-27/portada-primer-equipo.jpg','Jugadores del Melilla Ciudad del Deporte Enrique Soler en el García Pezzi','class="hero-bg" fetchpriority="high"')}
      <span class="kick">Tercera FEB · Grupo D-A</span>
      <h1>MELILLA<br>CIUDAD DEL<br>DEPORTE</h1>
      <p>Temporada ${esc(t)} · Formamos campeones, construimos personas</p>
      <div class="hero-cta">
        <button class="btn" data-go="club">Hazte del club</button>
        <button class="btn out" style="flex:0 0 54px" id="heroShare" aria-label="Compartir">↗</button>
      </div>
    </section>

    <div class="sect"><h2>Próximo partido</h2><button data-go="partidos">Calendario →</button></div>
    ${px ? tarjetaProximo(px) : `<div class="empty"><b>🏀</b>No hay próximos partidos confirmados. Consulta el calendario.</div>`}

    <div class="sect"><h2>La temporada en números</h2></div>
    <div class="mets rev">
      <div class="met"><b>${partidos().length}</b><span>Partidos</span></div>
      <div class="met"><b>${casa.length}</b><span>En casa</span></div>
      <div class="met"><b>${jugadores().length}</b><span>Jugadores</span></div>
      <div class="met"><b>${js.length}</b><span>Jugados</span></div>
    </div>

    ${bloqueLideres()}

    ${dest ? h`<div class="sect"><h2>Última hora</h2><button data-go="media">Todas →</button></div>
      ${tarjetaNoticia(dest, 0, true)}
      <div class="rail" style="margin-top:11px">${nots.slice(1,7).map(function(n,i){ return tarjetaNoticia(n,i+1); }).join('')}</div>` : ''}

    ${bloqueSiguientes()}

    <div class="sect"><h2>El club en 30 segundos</h2></div>
    <div class="card rev">
      <div class="li"><div class="li-ic">📅</div><div class="li-b"><b>Desde 1996</b><small>30 años formando jugadores en Melilla</small></div></div>
      <div class="li"><div class="li-ic">🏀</div><div class="li-b"><b>${((D.cantera&&D.cantera.equipos)||[]).length} equipos de cantera</b><small>Desde psicomotricidad hasta junior</small></div></div>
      <div class="li"><div class="li-ic">🏟️</div><div class="li-b"><b>Pabellón Guillermo García Pezzi</b><small>Consulta fecha y hora en cada partido</small></div></div>
      <button class="li" data-go="club"><div class="li-ic">🧡</div><div class="li-b"><b>Hazte del club</b><small>Toda la temporada ${esc(t)}</small></div><span class="li-a">›</span></button>
    </div>
    ${pie()}`;

  $('heroShare').onclick = function(){
    compartir('CD Enrique Soler','El basket de Melilla. Sigue al Enrique Soler en Tercera FEB.');
  };
  arrancarCuentaAtras();
  animarLideres();
};

function tarjetaProximo(p){
  var enCasaPartido=enCasa(p);
  var d=fchDate(p.fecha, p.hora||'00:00');
  var rival=enCasaPartido?p.visitante:p.local;
  return h`
    <div class="next" id="nextCard">
      <div class="next-top">
        <span class="next-jor">Jornada ${esc(p.jornada)}</span>
        <span class="chip ${enCasaPartido?'casa':'fuera'}">${enCasaPartido?'🏠 En casa':'✈️ Fuera'}</span>
      </div>
      <div class="next-vs">
        <div class="tm">
          <div class="crest">${enCasaPartido?escudoNuestro():escudoRival(p.local)}</div>
          <b>${esc(cortar(p.local))}</b>
        </div>
        <span class="vs">VS</span>
        <div class="tm">
          <div class="crest">${enCasaPartido?escudoRival(p.visitante):escudoNuestro()}</div>
          <b>${esc(cortar(p.visitante))}</b>
        </div>
      </div>
      <div class="cd" id="cd">
        <div class="cd-u"><b id="cdD">–</b><span>Días</span></div>
        <div class="cd-u"><b id="cdH">–</b><span>Horas</span></div>
        <div class="cd-u"><b id="cdM">–</b><span>Min</span></div>
        <div class="cd-u"><b id="cdS">–</b><span>Seg</span></div>
      </div>
      <div class="next-when">
        ${d?esc(DIA[d.getDay()]+' '+d.getDate()+' '+MES[d.getMonth()]+' '+d.getFullYear()):''}
        ${p.hora?' · '+esc(p.hora)+'h':' · <b>hora por confirmar</b>'}<br>
        ${esc([p.pabellon||'Pabellón pendiente',p.localidad].filter(Boolean).join(' · '))}
      </div>
      <div class="next-act">
        <button data-ics="${esc(p.jornada)}"><i>📅</i>Calendario</button>
        <button data-map="${esc(p.jornada)}"><i>📍</i>Cómo llegar</button>
        <button data-shr="${esc(p.jornada)}"><i>↗</i>Compartir</button>
      </div>
    </div>`;
}
function escudoNuestro(){ return '<img src="../logo.png" alt="CD Enrique Soler">'; }
function escudoRival(n){ return h`<span style="background:${colorDe(n)};width:100%;height:100%;display:grid;place-items:center;color:#fff">${esc(siglas(n))}</span>`; }
function cortar(n){
  n=String(n||'');
  if(esNuestro(n)) return 'Enrique Soler';
  return n.length>26 ? n.slice(0,24).trim()+'…' : n;
}
function arrancarCuentaAtras(){
  if(TICK){ clearInterval(TICK); TICK=null; }
  var p=proximo(); if(!p || !$('cdD')) return;
  if(!p.hora){$('cd').hidden=true;return;}
  var meta=fechaPartido(p); if(!meta) return;
  var pon=function(){
    var ms=meta-ahoraClub();
    if(ms<=0){
      var c=$('cd'); if(c) c.innerHTML='<div class="cd-u" style="grid-column:1/-1"><b style="color:var(--o)">'+(meta.toDateString()===ahoraClub().toDateString()?'¡HOY SE JUEGA!':'Resultado pendiente')+'</b><span>Vamos Soler</span></div>';
      clearInterval(TICK); TICK=null; return;
    }
    var s=Math.floor(ms/1000), dd=Math.floor(s/86400), hh=Math.floor(s%86400/3600),
        mm=Math.floor(s%3600/60), ss=s%60, z=function(n){ return ('0'+n).slice(-2); };
    if($('cdD')) $('cdD').textContent=dd;
    if($('cdH')) $('cdH').textContent=z(hh);
    if($('cdM')) $('cdM').textContent=z(mm);
    if($('cdS')) $('cdS').textContent=z(ss);
  };
  pon(); TICK=setInterval(pon,1000);
}
function bloqueLideres(){
  var defs=[['ppg','Máximo anotador','PTS'],['rpg','Rebotes','REB'],['apg','Asistencias','AST']];
  var cards=defs.map(function(d){
    var p=lider(d[0]); if(!p) return '';
    return h`<button class="ldr" data-jug="${esc(p.num)}">
      <div class="ldr-ph">
        ${p.foto?img(p.foto,p.nombre):h`<span class="ldr-mono">${esc(siglas(p.nombre))}</span>`}
        <span class="ldr-tag">${esc(d[1])}</span>
        <div class="ldr-val"><b>${esc(p[d[0]])}</b><i>${esc(d[2])}</i></div>
      </div>
      <div class="ldr-nm">${esc(p.nombre)}<small>${esc(p.pos)} · #${esc(p.num)} · ${esc(p.temporadaStats||'Estadísticas pendientes')}</small></div>
    </button>`;
  }).join('');
  if(!cards.trim()) return '';
  return h`<div class="sect"><h2>Líderes del equipo</h2><button data-go="plantilla">Plantilla →</button></div>
    <div class="rail">${cards}</div>
    <p class="lead">La temporada de las estadísticas se indica en cada jugador.</p>`;
}
function animarLideres(){}
function bloqueSiguientes(){
  var ahora=new Date();
  var sig=partidos().filter(function(p){
    return esFuturo(p);
  }).slice(1,4);
  if(!sig.length) return '';
  return h`<div class="sect"><h2>Y después…</h2></div>
    <div class="card rev">${sig.map(filaPartidoMini).join('')}</div>`;
}
function filaPartidoMini(p){
  var enCasaPartido=enCasa(p), d=fchDate(p.fecha);
  return h`<button class="li" data-pt="${esc(p.jornada)}">
    <div class="li-ic">${enCasaPartido?'🏠':'✈️'}</div>
    <div class="li-b"><b>${esc(cortar(enCasaPartido?p.visitante:p.local))}</b>
      <small>J${esc(p.jornada)} · ${d?esc(DIA[d.getDay()]+' '+d.getDate()+' '+MES[d.getMonth()]):''}${p.hora?' · '+esc(p.hora)+'h':''}</small></div>
    <span class="li-a">›</span></button>`;
}

/* ─── PARTIDOS ─── */
V.partidos = function(sub){
  sub = sub || 'cal';
  main.innerHTML = h`
    <div class="sect" style="margin-top:6px"><h2>Partidos</h2>
      <button id="icsAll">📅 Toda la temporada</button></div>
    <div class="filters" style="margin-bottom:12px">
      <button class="chip ${sub==='cal'?'on':''}" data-sub="cal">Calendario</button>
      <button class="chip ${sub==='cls'?'on':''}" data-sub="cls">Clasificación</button>
    </div>
    <div id="ptBody"></div>`;
  $('icsAll').onclick=function(){ bajarIcs(partidos(),'enrique-soler-'+((D.partidos&&D.partidos.temporada)||'26-27')); };
  main.querySelectorAll('[data-sub]').forEach(function(b){
    b.onclick=function(){ ir('partidos', b.dataset.sub); };
  });
  $('ptBody').innerHTML = sub==='cls' ? tablaClasif() : calendario('todos');
  if(sub!=='cls') engancharFiltros();
};
function engancharFiltros(){
  main.querySelectorAll('[data-f]').forEach(function(b){
    b.onclick=function(){
      main.querySelectorAll('[data-f]').forEach(function(x){ x.classList.remove('on'); });
      b.classList.add('on'); buzz();
      $('calList').innerHTML = listaPartidos(b.dataset.f);
    };
  });
}
function calendario(f){
  return h`<div class="filters" style="margin-bottom:10px">
      <button class="chip on" data-f="todos">Todos</button>
      <button class="chip" data-f="casa">🏠 En casa</button>
      <button class="chip" data-f="fuera">✈️ Fuera</button>
    </div>
    <div id="calList">${listaPartidos(f)}</div>`;
}
function listaPartidos(f){
  var px=proximo();
  var lista=partidos().filter(function(p){
    if(f==='casa') return enCasa(p);
    if(f==='fuera') return !enCasa(p);
    return true;
  });
  if(!lista.length) return '<div class="empty"><b>📅</b>No hay partidos con este filtro.</div>';
  var out='', mesActual='';
  lista.forEach(function(p){
    var d=fchDate(p.fecha); if(!d) return;
    var m=MESL[d.getMonth()]+' '+d.getFullYear();
    if(m!==mesActual){ mesActual=m; out+=h`<div class="mth">${esc(m)}</div>`; }
    out+=filaPartido(p, px && px.jornada===p.jornada);
  });
  return out;
}
function filaPartido(p, esProx){
  var enCasaPartido=enCasa(p), d=fchDate(p.fecha), rival=enCasaPartido?p.visitante:p.local;
  var res='';
  if(p.resultado){
    var g=marcador(p), nl=g[0], nv=g[1];
    var gano = enCasaPartido ? nl>nv : nv>nl;
    res=h`<div class="mt-r"><b class="${gano?'w':'l'}">${esc(resultadoTexto(p))}</b><small class="${gano?'w':'l'}">${gano?'Victoria':'Derrota'}</small></div>`;
  }else{
    res=h`<div class="mt-r"><span class="mt-h">${p.hora?esc(p.hora):'—'}</span><small style="color:var(--dim2)">${esc(avisoPartido(p))}</small></div>`;
  }
  return h`<${p.resultado&&p.idFeb?'a href="../partido.html?id='+encodeURIComponent(p.idFeb)+'"':'button'} class="mt ${esProx?'nx':''}" ${p.resultado&&p.idFeb?'':'data-pt="'+esc(p.jornada)+'"'}>
    <div class="mt-d"><b>${d?d.getDate():'?'}</b><span>${d?esc(MES[d.getMonth()]):''}</span></div>
    <div class="mt-b"><b>${esc(cortar(rival))}</b>
      <span><em style="font-style:normal;color:var(--dim2)">J${esc(p.jornada)}</em> · ${enCasaPartido?'🏠 Casa':'✈️ Fuera'}${esProx?' · <em style="font-style:normal;color:var(--o);font-weight:800">PRÓXIMO</em>':''}</span><span>${esc([p.hora,p.pabellon,p.localidad].filter(Boolean).join(' · '))}</span></div>
    ${res}</${p.resultado&&p.idFeb?'a':'button'}>`;
}
function tablaClasif(){
  var c=clasif();
  if(!c.length) return '<div class="empty"><b>📊</b>La clasificación se llena al empezar la liga.</div>';
  var sinJugar=c.every(function(t){ return !t.pj; });
  return h`
    ${sinJugar?'<p class="lead">La liga no ha empezado: el orden es el del sorteo de la FEB, no una clasificación real.</p>':''}
    <div class="card"><table class="tb">
      <thead><tr><th>#</th><th>Equipo</th><th>PJ</th><th>G</th><th>P</th><th>Pts</th></tr></thead>
      <tbody>${c.map(function(t){
        var yo=esNuestro(t.equipo);
        return h`<tr class="${yo?'us':''}">
          <td><span class="pos">${esc(t.pos)}</span></td>
          <td>${esc(yo?'Enrique Soler':cortar(t.equipo))}</td>
          <td>${esc(t.pj)}</td><td>${esc(t.g)}</td><td>${esc(t.p)}</td><td><b>${esc(t.pts)}</b></td></tr>`;
      }).join('')}</tbody>
    </table></div>
    <p class="lead">Tercera FEB · Grupo D-A · ${c.length} equipos. Resultados oficiales en
      <a href="https://baloncestoenvivo.feb.es/" target="_blank" rel="noopener">Baloncesto en Vivo ↗</a></p>`;
}

/* ─── PLANTILLA ─── */
V.plantilla = function(sub){
  sub = sub || 'jug';
  var t=(D.plantilla&&D.plantilla.temporada)||'2026-27';
  main.innerHTML = h`
    <div class="sect" style="margin-top:6px"><h2>Plantilla ${esc(t)}</h2></div>
    <div class="filters" style="margin-bottom:12px">
      <button class="chip ${sub==='jug'?'on':''}" data-sub="jug">Jugadores</button>
      <button class="chip ${sub==='cmp'?'on':''}" data-sub="cmp">Comparar</button>
      <button class="chip ${sub==='stf'?'on':''}" data-sub="stf">Cuerpo técnico</button>
    </div>
    <div id="plBody"></div>`;
  main.querySelectorAll('[data-sub]').forEach(function(b){
    b.onclick=function(){ ir('plantilla', b.dataset.sub); };
  });
  var body=$('plBody');
  if(sub==='cmp'){ body.innerHTML=comparador(); engancharComparador(); }
  else if(sub==='stf'){ body.innerHTML=bloqueStaff(); }
  else body.innerHTML=rejillaJugadores();
};
function rejillaJugadores(){
  var js=jugadores();
  if(!js.length) return '<div class="empty"><b>👥</b>Plantilla en preparación.</div>';
  var porPos={};
  js.forEach(function(p){ (porPos[p.pos]=porPos[p.pos]||[]).push(p); });
  var orden=['Base','Alero','Ala-Pívot','Pívot'];
  var out='';
  orden.forEach(function(pos){
    if(!porPos[pos]) return;
    out += h`<div class="mth">${esc(pos)}${porPos[pos].length>1?'s':''} · ${porPos[pos].length}</div>
      <div class="grid2">${porPos[pos].map(tarjetaJugador).join('')}</div>`;
  });
  Object.keys(porPos).forEach(function(pos){
    if(orden.indexOf(pos)<0) out += h`<div class="mth">${esc(pos)}</div><div class="grid2">${porPos[pos].map(tarjetaJugador).join('')}</div>`;
  });
  return out + h`<p class="lead" style="margin-top:16px">${js.length} jugadores · Tercera FEB Grupo D-A.
    Toca una ficha para ver los datos completos.</p>`;
}
function tarjetaJugador(p){
  return h`<button class="pl rev" data-jug="${esc(p.num)}">
    <div class="pl-ph">
      ${p.foto?img(p.foto,p.nombre):h`<span class="pl-mono">${esc(siglas(p.nombre))}</span>`}
      <span class="pl-num">${esc(p.num)}</span>

    </div>
    <div class="pl-bd">
      <b>${esc(p.nombre)}</b><span>${esc(p.pos)} · Estadísticas ${esc(p.temporadaStats||'PENDIENTE')}</span>
      ${p.pj?h`<div class="pl-st">
        <i><b>${esc(p.ppg||'–')}</b>PTS</i><i><b>${esc(p.rpg||'–')}</b>REB</i><i><b>${esc(p.apg||'–')}</b>AST</i>
      </div>`:h`<div class="pl-st"><i style="color:var(--o)">Estadísticas pendientes</i></div>`}
    </div></button>`;
}
function bloqueStaff(){
  var s=staff();
  if(!s.length) return '<div class="empty"><b>📋</b>Sin datos del cuerpo técnico.</div>';
  return h`<div class="card">${s.map(function(m){
    return h`<div class="li"><div class="li-ic">${esc(m.icon||'🏀')}</div>
      <div class="li-b"><b>${esc(m.nombre)}</b><small>${esc(m.rol)}</small></div></div>`;
  }).join('')}</div>
  <p class="lead">El cuerpo técnico del primer equipo en la Tercera FEB.</p>`;
}
function comparador(){
  var js=jugadores().filter(function(p){ return p.pj; });
  if(js.length<2) return '<div class="empty"><b>⚖️</b>Hacen falta al menos dos jugadores con datos.</div>';
  var ops=function(sel){ return js.map(function(p){
    return h`<option value="${esc(p.num)}" ${p.num===sel?'selected':''}>#${esc(p.num)} ${esc(p.nombre)}</option>`; }).join(''); };
  return h`
    <div class="pick">
      <select id="cmpA" aria-label="Jugador A">${ops(js[0].num)}</select>
      <b style="color:var(--dim2);font-size:12px">VS</b>
      <select id="cmpB" aria-label="Jugador B">${ops(js[1].num)}</select>
    </div>
    <div class="card pad" id="cmpOut" style="margin-top:12px"></div>
    <p class="lead">Consulta la temporada de estadísticas en la ficha de cada jugador.</p>`;
}
function engancharComparador(){
  var pinta=function(){
    var js=jugadores();
    var a=js.filter(function(p){ return String(p.num)===$('cmpA').value; })[0];
    var b=js.filter(function(p){ return String(p.num)===$('cmpB').value; })[0];
    if(!a||!b) return;
    var filas=[['ppg','Puntos'],['rpg','Rebotes'],['apg','Asistencias'],['pj','Partidos']];
    var extra=[['val','Valoración'],['min','Minutos']];
    var html=h`<div style="display:grid;grid-template-columns:1fr 62px 1fr;gap:9px;align-items:center;padding-bottom:12px;border-bottom:1px solid var(--line)">
      <div style="text-align:right"><b style="font-size:14px;font-weight:800">${esc(a.nombre)}</b><br><small style="color:var(--dim2);font-size:11px">#${esc(a.num)} · ${esc(a.pos)} · ${esc(a.temporadaStats||'PENDIENTE')}</small></div>
      <div class="cmp-lb">vs</div>
      <div><b style="font-size:14px;font-weight:800">${esc(b.nombre)}</b><br><small style="color:var(--dim2);font-size:11px">#${esc(b.num)} · ${esc(b.pos)} · ${esc(b.temporadaStats||'PENDIENTE')}</small></div>
    </div>`;
    filas.forEach(function(f){
      var va=num(a[f[0]]), vb=num(b[f[0]]), mx=Math.max(va,vb)||1;
      html+=h`<div class="cmp-r">
        <div class="cmp-l"><span class="cmp-v" style="color:${va>=vb?'var(--o)':'var(--dim)'}">${esc(a[f[0]]||'–')}</span>
          <div class="cmp-b a"><i style="width:${(va/mx*100).toFixed(1)}%"></i></div></div>
        <div class="cmp-lb">${esc(f[1])}</div>
        <div><span class="cmp-v" style="color:${vb>va?'#6C8DFF':'var(--dim)'}">${esc(b[f[0]]||'–')}</span>
          <div class="cmp-b b"><i style="width:${(vb/mx*100).toFixed(1)}%"></i></div></div>
      </div>`;
    });
    extra.forEach(function(f){
      var sa=(a.statsDetalle||{})[f[0]], sb=(b.statsDetalle||{})[f[0]];
      if(!sa && !sb) return;
      html+=h`<div class="cmp-r"><div class="cmp-l"><span class="cmp-v" style="font-size:14px">${esc(sa||'–')}</span></div>
        <div class="cmp-lb">${esc(f[1])}</div>
        <div><span class="cmp-v" style="font-size:14px">${esc(sb||'–')}</span></div></div>`;
    });
    $('cmpOut').innerHTML=html;
    // relanza la animación de las barras
    requestAnimationFrame(function(){
      $('cmpOut').querySelectorAll('.cmp-b i').forEach(function(i){ var w=i.style.width; i.style.width='0'; requestAnimationFrame(function(){ i.style.width=w; }); });
    });
  };
  $('cmpA').onchange=pinta; $('cmpB').onchange=pinta; pinta();
}

/* ─── MEDIA ─── */
V.media = function(sub){
  sub = sub || 'nws';
  main.innerHTML = h`
    <div class="sect" style="margin-top:6px"><h2>Media</h2></div>
    <div class="filters" style="margin-bottom:12px">
      <button class="chip ${sub==='nws'?'on':''}" data-sub="nws">Noticias</button>
      <button class="chip ${sub==='gal'?'on':''}" data-sub="gal">Galería</button>
    </div>
    <div id="mdBody"></div>`;
  main.querySelectorAll('[data-sub]').forEach(function(b){
    b.onclick=function(){ ir('media', b.dataset.sub); };
  });
  $('mdBody').innerHTML = sub==='gal' ? galeria() : listaNoticias();
  if(sub==='gal') engancharGaleria();
};
function listaNoticias(){
  var n=noticias();
  if(!n.length) return '<div class="empty"><b>📰</b>Sin noticias por ahora.</div>';
  return tarjetaNoticia(n[0],0,true) + h`<div class="card" style="margin-top:12px">${
    n.slice(1).map(function(x,i){ return filaNoticia(x,i+1); }).join('')}</div>`;
}
function tarjetaNoticia(n,i,grande){
  return h`<button class="nw ${grande?'nw-hero':''} rev" data-nws="${i}">
    <div class="nw-ph">${imgNoticia(n)}
      ${n.tag?h`<span class="nw-tag" style="background:${esc(n.color||'#FF6B2B')}">${esc(n.tag)}</span>`:''}</div>
    <div class="nw-bd"><b>${esc(n.titulo)}</b><p>${esc(n.texto)}</p><small>${esc(n.fecha||'')}</small></div>
  </button>`;
}
function filaNoticia(n,i){
  return h`<button class="nw-li" data-nws="${i}">
    <div class="nw-li-ph">${imgNoticia(n)}</div>
    <div><b>${esc(n.titulo)}</b><small>${esc(n.tag||'')} · ${esc(n.fecha||'')}</small></div>
    <span class="li-a">›</span></button>`;
}
/* Fotos de galería: las foto-NNN tienen miniatura en /galeria/thumbs */
var GAL=(function(){
  var l=[];
  for(var i=1;i<=50;i++) l.push('foto-'+('00'+i).slice(-3));
  return l.concat(['foto-primer-equipo','foto-pabellon','foto-infantil-nacional','foto-pre-peques',
    'aficion-cantera','mario-gamez-accion','farid-chekri-accion','sergio-curbelo-accion',
    'juan-martin-accion','miracle-bamadu-accion','javi-bosch-accion',
    'wasim-elotmani-accion','faris-chekri-accion','tomas-liberatore-accion']);
})();
function galeria(){
  return h`<div class="gal">${GAL.map(function(f,i){
    var th=/^foto-\d/.test(f) || /^foto-(primer|pabellon|infantil|pre-)/.test(f)
      ? '../galeria/thumbs/'+f+'.webp' : '../galeria/'+f+'.webp';
    return h`<button data-gal="${i}" aria-label="Foto ${i+1}">
      <img src="${esc(th)}" alt="" loading="lazy" decoding="async"
        onerror="this.src='../galeria/${esc(f)}.jpg'"></button>`;
  }).join('')}</div>
  <p class="lead">${GAL.length} fotos del club. Toca una para verla a pantalla completa.</p>`;
}
function engancharGaleria(){
  main.querySelectorAll('[data-gal]').forEach(function(b){
    b.onclick=function(){ abrirLightbox(+b.dataset.gal); };
  });
}
var LBi=0;
function abrirLightbox(i){
  LBi=(i+GAL.length)%GAL.length;
  var lb=$('lb'); lb.hidden=false; document.body.classList.add('lock');
  var f=GAL[LBi];
  lb.innerHTML=h`
    <div class="lb-hd"><span>${LBi+1} / ${GAL.length}</span><button id="lbX" aria-label="Cerrar">✕</button></div>
    <div class="lb-im"><picture><source srcset="../galeria/${esc(f)}.webp" type="image/webp">
      <img src="../galeria/${esc(f)}.jpg" alt="Foto ${LBi+1} del club"></picture></div>
    <div class="lb-ft"><button id="lbP">‹ Anterior</button><button id="lbN">Siguiente ›</button></div>`;
  $('lbX').onclick=cerrarLightbox;
  $('lbP').onclick=function(){ abrirLightbox(LBi-1); };
  $('lbN').onclick=function(){ abrirLightbox(LBi+1); };
  $('lbX').focus();
}
function cerrarLightbox(){ $('lb').hidden=true; $('lb').innerHTML=''; document.body.classList.remove('lock'); }

/* ─── CLUB ─── */
V.club = function(){
  var ap=D.apoyo||{};
  var so=ap.socio||{}, en=ap.entrada||{}, pro=ap.protector, fam=ap.familiar;
  var wa=ap.whatsapp||'34952699700';
  var cats=(D.categorias&&D.categorias.categorias)||[];
  var eqs=(D.cantera&&D.cantera.equipos)||[];
  var grupos={}; eqs.forEach(function(e){ (grupos[e.categoria]=grupos[e.categoria]||[]).push(e); });
  var prods=((D.tienda&&D.tienda.items)||[]).filter(function(p){ return p.disponible!==false; });

  main.innerHTML = h`
    <div class="sect" style="margin-top:6px"><h2>Hazte del club</h2></div>
    <div class="ab hi rev">
      <h3>${esc(so.titulo||'Abono de socio')}</h3>
      <p>${esc(so.periodo||'toda la temporada')}. Entras a todos los partidos en casa y sostienes al club.</p>
      <button class="btn" style="margin-top:13px" id="waSocio">Lo quiero · escribir por WhatsApp</button>
    </div>
    <div class="row2" style="margin-top:9px">
      <div class="ab rev">
        <h3 style="font-size:14px">${esc(en.titulo||'Entrada')}</h3><p>${esc(en.periodo||'un partido')}</p></div>
      ${fam?h`<div class="ab rev">
        <h3 style="font-size:14px">${esc(fam.titulo)}</h3><p>${esc(fam.gancho||'')}</p></div>`:''}
    </div>
    ${pro?h`<div class="ab rev" style="margin-top:9px">
      <h3>${esc(pro.titulo)}</h3><p>${esc(pro.gancho||'')}</p>
      ${pro.incluye?h`<ul>${pro.incluye.map(function(x){return '<li>'+esc(x)+'</li>';}).join('')}</ul>`:''}
    </div>`:''}
    ${ap.fila0&&ap.fila0.activa?h`<div class="card pad rev" style="margin-top:9px">
      <span class="kick">${esc(ap.fila0.gancho||'Fila 0')}</span>
      <h3 style="font-size:16px;margin-top:5px">${esc(ap.fila0.titulo)}</h3>
      <p class="lead" style="margin:6px 0 0">${esc(ap.fila0.texto)}</p></div>`:''}

    <div class="sect"><h2>La cantera</h2></div>
    <p class="lead" style="margin-top:-4px">${eqs.length} equipos, de la psicomotricidad al junior. Aquí empieza todo.</p>
    ${Object.keys(grupos).map(function(g,i){
      return h`<div class="acc ${i===0?'op':''}"><button class="acc-h">
        <b>${esc(g)}</b><em>${grupos[g].length} equipos</em><i>⌄</i></button>
        <div class="acc-b">${grupos[g].map(function(e){
          var c=e.genero==='Femenino'?'#FF6B9D':(e.genero==='Masculino'?'#2D5FD9':'#FFC53D');
          return h`<div class="eq-l"><span class="eq-dot" style="background:${c}"></span>
            <b>${esc(e.nombre)}</b><span>${esc(e.genero)}</span></div>`;
        }).join('')}</div></div>`;
    }).join('')}

    ${cats.length?h`<div class="sect"><h2>Categorías ${esc((D.categorias&&D.categorias.temporada)||'')}</h2></div>
      <div class="card"><table class="tb">
        <thead><tr><th>Categoría</th><th>Edad</th><th>Nacidos</th></tr></thead>
        <tbody>${cats.map(function(c){
          return h`<tr><td style="text-align:left;font-weight:700">${esc(c.emoji||'')} ${esc(c.label)}</td>
            <td>${esc(c.edad)}</td><td>${esc(c.nacidos)}</td></tr>`;
        }).join('')}</tbody></table></div>
      <button class="btn out" style="margin-top:10px" id="waInscribir">Quiero apuntar a un niño o niña</button>`:''}

    ${prods.length?h`<div class="sect"><h2>Tienda oficial</h2></div>
      <div class="rail">${prods.slice(0,8).map(function(p){
        return h`<button class="pr" data-prod="${esc(p.nombre)}">
          <div class="pr-ph">${p.imagen?img(p.imagen,p.nombre):''}</div>
          <div class="pr-bd"><b>${esc(p.nombre)}</b><strong>${esc(p.precio)} €</strong></div></button>`;
      }).join('')}</div>`:''}

    <div class="sect"><h2>Dónde estamos</h2></div>
    <div class="card">
      <button class="li" id="mapPab"><div class="li-ic">🏟️</div><div class="li-b"><b>Pabellón Guillermo García Pezzi</b><small>Consulta fecha y hora en el calendario</small></div><span class="li-a">›</span></button>
      <button class="li" id="mapSede"><div class="li-ic">📍</div><div class="li-b"><b>Calle Escultor Mustafa Arruf nº 8</b><small>Sede del club · Melilla</small></div><span class="li-a">›</span></button>
      <a class="li" href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener"><div class="li-ic">💬</div><div class="li-b"><b>WhatsApp del club</b><small>Dudas, abonos, inscripciones</small></div><span class="li-a">›</span></a>
      <a class="li" href="mailto:enriquesolergerencia@gmail.com"><div class="li-ic">✉️</div><div class="li-b"><b>enriquesolergerencia@gmail.com</b><small>Correo de gerencia</small></div><span class="li-a">›</span></a>
    </div>

    <div class="socs">
      <a href="https://instagram.com/c.d.enriquesoler" target="_blank" rel="noopener" aria-label="Instagram">📷</a>
      <a href="https://twitter.com/CAMESoler" target="_blank" rel="noopener" aria-label="X">𝕏</a>
      <a href="https://cdenriquesoler-web.davidaserrafai.workers.dev/" target="_blank" rel="noopener" aria-label="Web">🌐</a>
      <a href="https://baloncestoenvivo.feb.es/" target="_blank" rel="noopener" aria-label="FEB">📊</a>
    </div>
    ${pie()}`;

  var waMsg=function(t){ window.open('https://wa.me/'+wa+'?text='+encodeURIComponent(t),'_blank','noopener'); };
  $('waSocio').onclick=function(){ waMsg('¡Hola! Quiero el abono de socio de la temporada '+((D.plantilla&&D.plantilla.temporada)||'26-27')+'. ¿Cómo lo hago?'); };
  if($('waInscribir')) $('waInscribir').onclick=function(){ waMsg('¡Hola! Quiero información para apuntar a un niño/a a la escuela del CD Enrique Soler.'); };
  $('mapPab').onclick=function(){ mapa({local:'Enrique Soler'}); };
  $('mapSede').onclick=function(){ window.open('https://www.google.com/maps/search/?api=1&query='+encodeURIComponent('Calle Escultor Mustafa Arruf 8, Melilla'),'_blank','noopener'); };
  main.querySelectorAll('[data-prod]').forEach(function(b){
    b.onclick=function(){ waMsg('¡Hola! Me interesa "'+b.dataset.prod+'" de la tienda del club. ¿Me contáis?'); };
  });
  main.querySelectorAll('.acc-h').forEach(function(b){
    b.onclick=function(){ b.parentElement.classList.toggle('op'); buzz(); };
  });
};
function pie(){
  return h`<div class="foot">
    <b>Club Deportivo Enrique Soler</b><br>
    El primer equipo compite como Melilla Ciudad del Deporte Enrique Soler<br>
    Melilla · Desde 1996 · Tercera FEB Grupo D-A<br>
    <span style="opacity:.6">Los datos salen de la web del club: se actualizan solos.</span>
  </div>`;
}

/* ============================================================
   FICHAS (bottom sheets)
   ============================================================ */
function abrirSheet(html){
  var ov=$('sheetOv'), sh=$('sheet');
  sh.innerHTML='<div class="sheet-hd"></div>'+html;
  ov.hidden=false; document.body.classList.add('lock');
  requestAnimationFrame(function(){ ov.classList.add('show'); });
  sh.scrollTop=0;
}
function cerrarSheet(){
  var ov=$('sheetOv');
  ov.classList.remove('show'); document.body.classList.remove('lock');
  setTimeout(function(){ ov.hidden=true; $('sheet').innerHTML=''; },300);
}
function fichaJugador(numero){
  var p=jugadores().filter(function(x){ return String(x.num)===String(numero); })[0];
  if(!p) return;
  var f=p.ficha||{}, sd=p.statsDetalle||{};
  var maxP=Math.max.apply(null,jugadores().map(function(x){ return num(x.ppg); }).concat([1]));
  var pagWeb=nombreAPagina(p.nombre);
  abrirSheet(h`
    <div class="sh-hero">
      ${p.foto?img(p.foto,p.nombre):h`<span class="pl-mono" style="font-size:80px">${esc(siglas(p.nombre))}</span>`}
      <span class="sh-hero-num">${esc(p.num)}</span>
      <div class="sh-hero-tx"><span class="kick">${esc(p.pos)}</span><h2>${esc(p.nombre)}</h2></div>
    </div>
    <div class="sh-p">
      ${p.pj?h`<div class="sts">
        <div class="st"><b>${esc(p.pj)}</b><span>Partidos</span></div>
        <div class="st"><b style="color:var(--o)">${esc(p.ppg)}</b><span>Puntos</span></div>
        <div class="st"><b>${esc(p.rpg)}</b><span>Rebotes</span></div>
        <div class="st"><b>${esc(p.apg)}</b><span>Asist.</span></div>
      </div>
      <div style="margin-top:12px">
        <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--dim2);font-weight:750">
          <span>PUNTOS POR PARTIDO · ${esc(p.temporadaStats||'PENDIENTE')}</span><span>${esc(p.ppg)} de ${maxP.toString().replace('.',',')} (tope del equipo)</span></div>
        <div class="bar-cmp"><i id="bJ" style="width:0"></i></div>
      </div>`:h`<div class="card pad" style="background:var(--surf2)">
        <span class="kick">Estadísticas pendientes</span>
        <p class="lead" style="margin:5px 0 0">No hay promedios disponibles para este jugador.</p></div>`}

      ${Object.keys(f).length?h`<div class="fichas">
        ${f.altura?h`<div class="ficha"><span>Altura</span><b>${esc(f.altura)}</b></div>`:''}
        ${f.peso?h`<div class="ficha"><span>Peso</span><b>${esc(f.peso)}</b></div>`:''}
        ${f.edad?h`<div class="ficha"><span>Edad</span><b>${esc(f.edad)}</b></div>`:''}
        ${f.nacionalidad?h`<div class="ficha"><span>Nacionalidad</span><b>${esc(f.nacionalidad)}</b></div>`:''}
        ${f.nacimiento?h`<div class="ficha" style="grid-column:1/-1"><span>Nacido en</span><b>${esc(f.nacimiento)}</b></div>`:''}
      </div>`:''}

      ${(sd.min||sd.val||sd.tc||sd.tl||sd.t3||sd.tap)?h`
        <div class="sect" style="margin:18px 0 8px"><h2 style="font-size:15px">Detalle</h2></div>
        <div class="sts">
          ${sd.min?h`<div class="st"><b style="font-size:16px">${esc(sd.min)}</b><span>Minutos</span></div>`:''}
          ${sd.val?h`<div class="st"><b style="font-size:16px">${esc(sd.val)}</b><span>Valoración</span></div>`:''}
          ${sd.tc?h`<div class="st"><b style="font-size:16px">${esc(sd.tc)}</b><span>T. campo</span></div>`:''}
          ${sd.tl?h`<div class="st"><b style="font-size:16px">${esc(sd.tl)}</b><span>T. libres</span></div>`:''}
          ${sd.t3?h`<div class="st"><b style="font-size:16px">${esc(sd.t3)}</b><span>Triples</span></div>`:''}
          ${sd.tap?h`<div class="st"><b style="font-size:16px">${esc(sd.tap)}</b><span>Tapones</span></div>`:''}
        </div>`:''}

      ${(p.trayectoria&&p.trayectoria.length)?h`
        <div class="sect" style="margin:18px 0 4px"><h2 style="font-size:15px">Trayectoria</h2></div>
        <div class="tl">${p.trayectoria.map(function(t){
          return h`<div class="tl-i"><b>${esc(t.club)}</b><span>${esc(t.temporadas)}</span></div>`; }).join('')}</div>`:''}

      <div class="row2" style="margin-top:16px">
        <button class="btn out sm" style="width:auto" id="shJug">↗ Compartir</button>
        ${pagWeb?h`<a class="btn out sm" style="width:auto" href="../${esc(pagWeb)}" target="_blank" rel="noopener">Ficha completa ↗</a>`:''}
      </div>
      <button class="btn out" style="margin-top:9px" onclick="cerrarSheet()">Cerrar</button>
    </div>`);
  if($('bJ')) requestAnimationFrame(function(){ $('bJ').style.width=(num(p.ppg)/maxP*100).toFixed(1)+'%'; });
  if($('shJug')) $('shJug').onclick=function(){
    compartir(p.nombre+' · CD Enrique Soler',
      p.nombre+', '+p.pos.toLowerCase()+' del Enrique Soler'+(p.pj?' ('+p.ppg+' puntos por partido)':'')+'.',
      pagWeb?'https://cdenriquesoler-web.davidaserrafai.workers.dev/'+pagWeb:null);
  };
}
/* Enlaza con la página de fichaje/renovación de la web si existe */
var PAGS=['fichaje-miracle-bamadu','fichaje-juan-martin','renovacion-mario-gamez','renovacion-sergio-curbelo',
  'renovacion-wasim-elotmani','renovacion-farid-chekri','renovacion-faris-chekri',
  'renovacion-javi-bosch','renovacion-tomas-liberatore'];
function nombreAPagina(nombre){
  var slug=String(nombre||'').toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g,'')
    .replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  for(var i=0;i<PAGS.length;i++){
    var p=PAGS[i];
    if(p.indexOf(slug)>=0 || slug.indexOf(p.replace(/^(fichaje|renovacion)-/,''))>=0) return p+'.html';
  }
  return null;
}
function fichaPartido(jornada){
  var p=partidos().filter(function(x){ return String(x.jornada)===String(jornada); })[0];
  if(!p) return;
  var enCasaPartido=enCasa(p), d=fchDate(p.fecha, p.hora||'00:00');
  if(p.resultado&&p.idFeb){location.href='../partido.html?id='+encodeURIComponent(p.idFeb);return;}
  var cro=((D.cronicas&&D.cronicas.cronicas)||[]).filter(function(c){
    return !c.borrador && String(c.jornada)===String(p.jornada); })[0];
  abrirSheet(h`
    <div class="sh-p" style="padding-top:6px">
      <div style="text-align:center;padding:6px 0 14px">
        <span class="kick">Jornada ${esc(p.jornada)} · Tercera FEB</span>
        <div class="next-vs" style="padding:16px 0 4px">
          <div class="tm"><div class="crest">${enCasaPartido?escudoNuestro():escudoRival(p.local)}</div><b>${esc(cortar(p.local))}</b></div>
          <span class="vs">${p.resultado?esc(resultadoTexto(p)):esc(avisoPartido(p))}</span>
          <div class="tm"><div class="crest">${enCasaPartido?escudoRival(p.visitante):escudoNuestro()}</div><b>${esc(cortar(p.visitante))}</b></div>
        </div>
      </div>
      <div class="card">
        <div class="li"><div class="li-ic">📅</div><div class="li-b"><b>${d?esc(DIA[d.getDay()]+' '+d.getDate()+' de '+MESL[d.getMonth()].toLowerCase()+' de '+d.getFullYear()):'Fecha por confirmar'}</b><small>${p.hora?esc(p.hora)+' h':'Hora por confirmar por la FEB'}</small></div></div>
        <div class="li"><div class="li-ic">${enCasaPartido?'🏠':'✈️'}</div><div class="li-b"><b>${enCasaPartido?'Jugamos en casa':'Jugamos fuera'}</b><small>${esc([p.pabellon||'Pabellón pendiente',p.localidad].filter(Boolean).join(' · '))}</small></div></div>
      </div>
      ${cro?h`<div class="card pad" style="margin-top:9px"><span class="kick">Crónica</span>
        <h3 style="font-size:16px;margin-top:5px">${esc(cro.titular)}</h3>
        <p class="lead" style="margin:6px 0 10px">${esc(cro.entradilla)}</p>
        <a class="btn out sm" style="width:auto" href="../cronica.html?id=${esc(cro.id)}" target="_blank" rel="noopener">Leer la crónica ↗</a></div>`:''}
      <button class="btn" style="margin-top:12px" id="ptIcs">📅 Añadir a mi calendario</button>
      <div class="row2" style="margin-top:9px">
        <button class="btn out" id="ptMap">📍 Cómo llegar</button>
        <button class="btn out" id="ptShr">↗ Compartir</button>
      </div>
      <a class="btn out" style="margin-top:9px" href="https://baloncestoenvivo.feb.es/" target="_blank" rel="noopener">Resultado oficial FEB ↗</a>
      <button class="btn out" style="margin-top:9px" onclick="cerrarSheet()">Cerrar</button>
    </div>`);
  $('ptIcs').onclick=function(){ bajarIcs([p],'enrique-soler-j'+p.jornada); };
  $('ptMap').onclick=function(){ mapa(p); };
  $('ptShr').onclick=function(){
    compartir('J'+p.jornada+' · Enrique Soler',
      p.local+' vs '+p.visitante+(d?' · '+DIA[d.getDay()]+' '+d.getDate()+' '+MES[d.getMonth()]:'')+(p.hora?' '+p.hora+'h':''));
  };
}
function fichaNoticia(i){
  var n=noticias()[i]; if(!n) return;
  abrirSheet(h`
    ${n.imagen?h`<div class="sh-hero" style="height:300px">${img(n.imagen,n.titulo,'style="object-position:center top"')}</div>`:'<div style="height:10px"></div>'}
    <div class="sh-p">
      ${n.tag?h`<span class="chip" style="background:${esc(n.color||'#FF6B2B')};border-color:transparent;color:#fff">${esc(n.tag)}</span>`:''}
      <h2 style="font-size:22px;margin:10px 0 6px">${esc(n.titulo)}</h2>
      <small style="color:var(--dim2);font-weight:700;letter-spacing:.05em;text-transform:uppercase;font-size:11px">${esc(n.fecha||'')}</small>
      <p class="lead" style="font-size:14.5px;margin-top:12px">${esc(n.texto)}</p>
      ${n.enlace?h`<a class="btn" style="margin-top:14px" href="../${esc(n.enlace)}" target="_blank" rel="noopener">Leer la noticia completa ↗</a>`:''}
      <button class="btn out" style="margin-top:9px" id="nwShr">↗ Compartir</button>
      <button class="btn out" style="margin-top:9px" onclick="cerrarSheet()">Cerrar</button>
    </div>`);
  $('nwShr').onclick=function(){
    compartir(n.titulo, n.titulo, n.enlace?'https://cdenriquesoler-web.davidaserrafai.workers.dev/'+n.enlace:null);
  };
}

/* ============================================================
   ROUTER (con hash → el botón atrás del móvil funciona)
   ============================================================ */
function ir(vista, arg, sinHistorial){
  var hash='#'+vista+(arg?'/'+arg:'');
  if(!sinHistorial && location.hash!==hash){ location.hash=hash; return; } // el evento hashchange pinta
  pintar(vista, arg);
}
function pintar(vista, arg){
  if(!V[vista]) vista='inicio';
  VIEW=vista; ARG=arg||null;
  if(TICK){ clearInterval(TICK); TICK=null; }

  var dibuja=function(){
    try{ V[vista](arg); }
    catch(e){
      console.error(e);
      main.innerHTML='<div class="empty"><b>😕</b>Algo se ha torcido aquí.<br>'+
        '<button class="btn out sm" style="margin:14px auto 0" onclick="location.reload()">Recargar</button></div>';
    }
    document.querySelectorAll('.tab').forEach(function(t){
      t.classList.toggle('is-on', t.dataset.go===vista);
    });
    var subs={inicio:'Tercera FEB · 2026-27',partidos:'Calendario y clasificación',
      plantilla:jugadores().length+' jugadores · '+((D.plantilla&&D.plantilla.temporada)||''),media:'Noticias y galería',club:'Cantera, abonos y contacto'};
    $('barSub').textContent=subs[vista]||'';
    window.scrollTo(0,0);
    revelar();
  };

  // Transición nativa entre vistas. Sólo si: existe, no es el primer
  // pintado (no hay nada de donde salir), no hay otra en marcha y la
  // pestaña está visible — en segundo plano el navegador la aborta.
  // Sus tres promesas se capturan siempre: una transición abortada es
  // normal (cambiar de pestaña a media animación) y no debe ensuciar
  // la consola ni romper el pintado, que ya ha ocurrido igualmente.
  var puedo = document.startViewTransition && !REDUCE && PINTADO &&
              !EN_TRANSICION && document.visibilityState === 'visible';
  PINTADO = true;
  if(!puedo){ dibuja(); return; }

  EN_TRANSICION = true;
  var nada = function(){};
  try{
    var vt = document.startViewTransition(dibuja);
    if(vt.ready) vt.ready.catch(nada);
    if(vt.updateCallbackDone) vt.updateCallbackDone.catch(nada);
    if(vt.finished) vt.finished.catch(nada).then(function(){ EN_TRANSICION=false; });
    else EN_TRANSICION=false;
  }catch(e){
    EN_TRANSICION=false;
    dibuja();   // la transición no se pudo abrir: pinta directo
  }
}
var REVEAL_NET = null;
function revelar(){
  var els=main.querySelectorAll('.rev');
  if(REDUCE || !('IntersectionObserver' in window)){
    els.forEach(function(e){ e.classList.add('in'); }); return;
  }
  var io=new IntersectionObserver(function(ents){
    ents.forEach(function(en){
      // También revela lo que ya ha quedado POR ENCIMA de la pantalla:
      // con un scroll rápido un elemento puede pasar de largo sin llegar
      // a intersecar nunca, y se quedaría invisible para siempre.
      if(en.isIntersecting || en.boundingClientRect.top < 0){
        en.target.classList.add('in'); io.unobserve(en.target);
      }
    });
  },{rootMargin:'0px 0px -8% 0px'});
  els.forEach(function(e){ io.observe(e); });

  // Red de seguridad: pasados 2 s nada puede seguir oculto, sea lo que
  // haya hecho el scroll. Contenido invisible nunca es aceptable.
  clearTimeout(REVEAL_NET);
  REVEAL_NET=setTimeout(function(){
    main.querySelectorAll('.rev:not(.in)').forEach(function(e){ e.classList.add('in'); });
  },2000);
}
function delHash(){
  var p=(location.hash||'#inicio').slice(1).split('/');
  pintar(p[0]||'inicio', p[1]||null);
}

/* ─── eventos globales (delegación: sobrevive a los repintados) ─── */
document.addEventListener('click', function(e){
  var t;
  if((t=e.target.closest('[data-go]'))){ buzz(); ir(t.dataset.go); return; }
  if((t=e.target.closest('[data-jug]'))){ buzz(); fichaJugador(t.dataset.jug); return; }
  if((t=e.target.closest('[data-pt]'))){ buzz(); fichaPartido(t.dataset.pt); return; }
  if((t=e.target.closest('[data-nws]'))){ buzz(); fichaNoticia(+t.dataset.nws); return; }
  if((t=e.target.closest('[data-ics]'))){ var p=proximo(); if(p) bajarIcs([p],'enrique-soler-j'+p.jornada); return; }
  if((t=e.target.closest('[data-map]'))){ var q=proximo(); if(q) mapa(q); return; }
  if((t=e.target.closest('[data-shr]'))){
    var s=proximo(); if(s) compartir('Próximo partido · Enrique Soler', s.local+' vs '+s.visitante+(s.hora?' · '+s.hora+'h':''));
    return;
  }
  if(e.target===$('sheetOv')) cerrarSheet();
});
document.addEventListener('keydown', function(e){
  if(e.key==='Escape'){ if(!$('lb').hidden) cerrarLightbox(); else if(!$('sheetOv').hidden) cerrarSheet(); }
  if(!$('lb').hidden){
    if(e.key==='ArrowRight') abrirLightbox(LBi+1);
    if(e.key==='ArrowLeft') abrirLightbox(LBi-1);
  }
});
/* Deslizar en el lightbox */
(function(){
  var x0=null;
  var lb=$('lb');
  lb.addEventListener('touchstart',function(e){ x0=e.touches[0].clientX; },{passive:true});
  lb.addEventListener('touchend',function(e){
    if(x0===null) return;
    var dx=e.changedTouches[0].clientX-x0;
    if(Math.abs(dx)>52) abrirLightbox(LBi+(dx<0?1:-1));
    x0=null;
  },{passive:true});
})();
window.addEventListener('hashchange', delHash);

/* Ocultar la barra al bajar, mostrarla al subir */
(function(){
  var last=0;
  window.addEventListener('scroll', function(){
    var y=window.scrollY, bar=$('bar');
    if(y>90 && y>last) bar.classList.add('hide'); else bar.classList.remove('hide');
    last=y;
  },{passive:true});
})();

/* Tema */
$('btnTema').onclick=function(){
  var act=localStorage.getItem('ces.tema')||'dark';
  var sig=act==='dark'?'light':'dark';
  localStorage.setItem('ces.tema',sig);
  document.documentElement.dataset.theme=sig;
  document.querySelector('meta[name=theme-color]').content = sig==='light'?'#F4F5F9':'#05060B';
  toast(sig==='light'?'Tema claro':'Tema oscuro'); buzz();
};
$('btnShare').onclick=function(){
  compartir('CD Enrique Soler · La app de la afición',
    'El basket de Melilla. Calendario, plantilla y noticias del Enrique Soler.',
    location.href.split('#')[0]);
};

/* Conexión */
function estadoRed(){ $('off').hidden = navigator.onLine; }
window.addEventListener('online', function(){ estadoRed(); cargar().then(function(){ pintar(VIEW,ARG); toast('Datos actualizados'); }); });
window.addEventListener('offline', estadoRed);

/* Instalación */
var promptInst=null;
window.addEventListener('beforeinstallprompt', function(e){
  e.preventDefault(); promptInst=e;
  if(!localStorage.getItem('ces.noInst')) setTimeout(function(){ $('inst').hidden=false; },7000);
});
$('instYes').onclick=function(){
  $('inst').hidden=true;
  if(promptInst){ promptInst.prompt(); promptInst=null; }
  else toast('En iPhone: Compartir → Añadir a pantalla de inicio');
};
$('instNo').onclick=function(){ $('inst').hidden=true; localStorage.setItem('ces.noInst','1'); };

/* Service worker */
if('serviceWorker' in navigator){
  window.addEventListener('load', function(){ navigator.serviceWorker.register('sw.js').catch(function(){}); });
}

/* ─── arranque ─── */
main.innerHTML='<div class="sk" style="height:300px;border-radius:26px"></div>'+
  '<div class="sk" style="height:220px;margin-top:22px"></div>'+
  '<div class="sk" style="height:90px;margin-top:12px"></div>';
estadoRed();
cargar().then(function(){
  delHash();
}).catch(function(e){
  console.error(e);
  main.innerHTML='<div class="empty"><b>📡</b>No hemos podido cargar los datos del club.<br>'+
    '<button class="btn out sm" style="margin:14px auto 0" onclick="location.reload()">Reintentar</button></div>';
});
