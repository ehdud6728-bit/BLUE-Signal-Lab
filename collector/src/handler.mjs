import {collect,getKisQuote} from './core.mjs';
import {createClient} from '@libsql/client/http';
import {createExternalRequestBudget,WATCHDOG_CRON} from './request-budget.mjs';
import {collectBasket} from './basket.mjs';
import {collectSearchPriority} from './search-quote-priority.mjs';
import {collectSymbolLivePriority} from './symbol-live.mjs';
import {createSharedQuoteFetcher} from './quote-cache.mjs';
import {mirrorQuotesToTurso,tursoMirrorEnabled} from './turso-mirror.mjs';
import {collectTursoDirect,tursoDirectMode} from './turso-direct.mjs';
import {collectTursoProvisional,tursoProvisionalMode} from './turso-provisional.mjs';
import {runProvisionalWatchdog} from './provisional-watchdog.mjs';
import {runTokenWatchdog} from './kis-token-watchdog.mjs';
import {FinalEodCountCache} from './final-eod-count-cache.mjs';

// Isolate-local, bounded proof of already finalized EOD; never caches quotes.
const finalEodCountCache=new FinalEodCountCache();

// The public HTTP surface stays health-only. An on-demand KIS quote is exposed
// through a named, non-HTTP WorkerEntrypoint in index.mjs, not here.
export default {
  async scheduled(_event,env,ctx){
    // A separate waitUntil chain: D1 quota failures in the legacy collector
    // cannot block the independently authenticated Turso-only KIS path.
    const directNow=new Date();
    // Separate invocations have independent Cloudflare subrequest allowances.
    // The existing watchdog gates retain their 5/10 minute cadence.
    if(_event?.cron===WATCHDOG_CRON){
      const budget=createExternalRequestBudget();
      const tick=Number.isFinite(_event?.scheduledTime)?new Date(_event.scheduledTime):directNow;
      const deps={tick,fetchFn:budget.normal,clientFactory:config=>createClient({...config,fetch:budget.normal})};
      ctx.waitUntil((async()=>{
        try{
          if(env.BLUE_KIS_TOKEN_WATCHDOG_ENABLED==='true')
            await runTokenWatchdog(env,directNow,deps).then(r=>console.log('BLUE_KIS_TOKEN_WATCHDOG '+JSON.stringify(r))).catch(()=>console.warn('BLUE_KIS_TOKEN_WATCHDOG_UNAVAILABLE'));
          if(env.BLUE_PROVISIONAL_WATCHDOG_ENABLED==='true')
            await runProvisionalWatchdog(env,directNow,deps).then(r=>console.log('BLUE_PROVISIONAL_WATCHDOG '+JSON.stringify(r))).catch(()=>console.warn('BLUE_PROVISIONAL_WATCHDOG_UNAVAILABLE'));
        }finally{console.log('BLUE_EXTERNAL_REQUEST_BUDGET lane=watchdog '+JSON.stringify(budget.stats()));}
      })());
      return;
    }
    const provisionalActive=tursoProvisionalMode(env,directNow)!=='OFF';
    const budget=createExternalRequestBudget({reserve:provisionalActive?6:0});
    const clientFactory=config=>createClient(config);
    // The full-market provisional pass has priority over the older research
    // candidates collector: never run two independent KIS polling loops.
    if(provisionalActive){
      ctx.waitUntil(collectTursoProvisional(env,directNow,{
        requestBudget:budget,clientFactory,finalEodCountCache,
        onFailure:({stage,code,attempted,valid})=>console.warn('BLUE_TURSO_PROVISIONAL_FAILURE_STAGE stage='+stage+' code='+code+' attempted='+attempted+' valid='+valid)
      })
        .then(result=>console.log('BLUE_TURSO_PROVISIONAL status='+result.status+
          ' eod_count_check='+(result.eod_count_check||'NONE')+
          ' phase='+(result.phase||'NONE')+
          ' sweep='+(result.sweep_mode||'NONE')+
          ' attempted='+(result.attempted||0)+
          ' saved='+(result.saved||0)+' rejected='+(result.rejected||0)+
          ' budget_limited='+(result.budget_limited===true)+
          ' turnover_valid='+(result.turnover_valid||0)+' turnover_missing='+(result.turnover_missing||0)+
          ' reasons='+Object.entries(result.reasons||{})
            .map(([key,value])=>key+':'+value).join(',').slice(0,240)))
        .catch(()=>console.warn('BLUE_TURSO_PROVISIONAL_FAILED')).finally(()=>{
          budget.release();console.log('BLUE_EXTERNAL_REQUEST_BUDGET lane=provisional '+JSON.stringify(budget.stats()));
        }));
    }else if(tursoDirectMode(env,directNow)!=='OFF'){
      ctx.waitUntil(collectTursoDirect(env,directNow,{
        clientFactory:config=>createClient({...config,fetch:budget.normal}),
        quote:(...args)=>getKisQuote(...args,budget.normal)
      })
        .then(result=>console.log('BLUE_TURSO_DIRECT status='+result.status+
          ' saved='+(result.saved||0)+' rejected='+(result.rejected||0)))
        .catch(()=>console.warn('BLUE_TURSO_DIRECT_FAILED')));
    }
    ctx.waitUntil((async()=>{
      const now=new Date(),minute=now.getUTCMinutes();
      const shared=createSharedQuoteFetcher((...args)=>getKisQuote(...args,budget.legacy));
      const deps={quote:shared.quote,preserveBasketPacing:true,fetchFn:budget.legacy};
      // One bounded Turso transaction per five-minute market tick, combining
      // basket and scan quotes by key. PILOT keeps its two-symbol total cap.
      // Verified quotes are queued BEFORE D1 persistence, with no new KIS calls.
      const toTurso=new Map();
      const mirrorOnTick=minute%5===0&&tursoMirrorEnabled(env,now);
      if(mirrorOnTick)deps.afterValidatedQuotes=(quotes)=>{
        for(const q of quotes){
          const key=`${q.trade_date_kst}:${q.market}:${q.code}`;
          const prev=toTurso.get(key);
          if(!prev||q.received_at_utc>prev.received_at_utc)toTurso.set(key,q);
        }
      };
      try{
        await collectSymbolLivePriority(env,now,deps).catch(()=>{console.warn('BLUE_SYMBOL_LIVE_UNAVAILABLE');});
        await collectSearchPriority(env,now,deps).catch(()=>{console.warn('BLUE_R1594_PRIORITY_UNAVAILABLE');});
        await collectBasket(env,now,deps).catch(()=>{console.warn('BLUE_R153_BASKET_UNAVAILABLE');});
        if(minute%5===0)await collect(env,now,deps);
      }finally{
        if(mirrorOnTick&&toTurso.size){
          ctx.waitUntil(mirrorQuotesToTurso(env,[...toTurso.values()],{now:new Date(),createClientFn:config=>createClient({...config,fetch:budget.legacy})})
            .then(result=>console.log(`BLUE_TURSO_MIRROR status=${result.status} mode=${result.mode||'OFF'} saved=${result.saved}`))
            .catch(()=>console.warn('BLUE_TURSO_MIRROR_WRITE_FAILED')));
        }
        console.log(`BLUE_QUOTE_SHARED provider_calls=${shared.stats.provider_calls} reused_calls=${shared.stats.reused_calls}`);
        console.log('BLUE_EXTERNAL_REQUEST_BUDGET lane=legacy '+JSON.stringify(budget.stats()));
      }
    })());
  },
  async fetch(request,env){
    const u=new URL(request.url);
    if(request.method==='GET'&&u.pathname==='/health'){
      return Response.json({status:'ok',version:'R1.4.2',enabled:env.COLLECTOR_ENABLED==='true',
        provisional_mode:tursoProvisionalMode(env,new Date()),
        schedule:'every minute; full market scan every five minutes; market gate Asia/Seoul',
        basket_batch_limit:Number(env.BASKET_BATCH_LIMIT||18),
        note:'No public manual-run endpoint.'},{headers:{'Cache-Control':'no-store'}});
    }
    return new Response('Not found',{status:404});
  }
};
