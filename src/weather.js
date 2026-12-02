import {WEATHER_LOCATIONS} from './engine.js';
const pending=new Map(),cache=new Map();
function last(city){
  if(cache.has(city))return cache.get(city);
  try{return JSON.parse(localStorage.getItem('pharmacy:weather:'+city)||'null');}catch{return null;}
}
export async function getWeather(city){
  const old=last(city);
  if(old&&Date.now()-old.fetched<3600000)return old;
  if(pending.has(city))return pending.get(city);
  const [latitude,longitude]=WEATHER_LOCATIONS[city];
  const params=new URLSearchParams({latitude,longitude,timezone:'Asia/Seoul',current:'temperature_2m,weather_code',daily:'weather_code,precipitation_probability_max',forecast_days:2});
  const request=(async()=>{
    try{
      const r=await fetch('https://api.open-meteo.com/v1/forecast?'+params,{signal:AbortSignal.timeout(9000)});
      if(!r.ok)throw Error();
      const data=await r.json(),c=data.current;
      if(!Number.isFinite(c?.weather_code)||!Number.isFinite(c?.temperature_2m))throw Error();
      const w={fetched:Date.now(),time:c.time,code:c.weather_code,temp:Math.round(c.temperature_2m),rain:data.daily?.precipitation_probability_max?.[1]};
      cache.set(city,w);try{localStorage.setItem('pharmacy:weather:'+city,JSON.stringify(w));}catch{}return w;
    }catch{return old?{...old,stale:true}:null;}finally{pending.delete(city);}
  })();pending.set(city,request);return request;
}
export const sky=code=>code===0?'맑음':code<=3?'구름':code<=48?'안개':code>=95?'뇌우':(code>=71&&code<=77)||code>=85&&code<=86?'눈':'비';

