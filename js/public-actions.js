import {searchPlaces,categories} from './places.js';
import {getWeather,getAqi} from './city-data.js';

export function action(name,description,properties,execute,required=[]) {
  return {name,description,effect:'read',availability:'local-only',
    inputSchema:{type:'object',properties,required,additionalProperties:false},
    execute(args,context={}) {
      if (!args || Object.getPrototypeOf(args)!==Object.prototype ||
          Object.keys(args).some(key=>!Object.hasOwn(properties,key)||typeof args[key]!==(
            properties[key].type==='integer'?'number':properties[key].type)) ||
          required.some(key=>!Object.hasOwn(args,key))) return {ok:false,reason:'Invalid arguments.'};
      return execute(args,context);
    }};
}
export const reads=[
  action('search_places','Search IndoreCity by query or category. Returns catalogue IDs, names and addresses.',{
    query:{type:'string',maxLength:100},category:{type:'string',enum:categories},
    limit:{type:'integer',minimum:1,maximum:10}
  },searchPlaces),
  action('get_weather','Latest available Indore weather in Celsius, percent humidity and wind km/h.',{},
    (_,ctx)=>getWeather(ctx.signal)),
  action('get_aqi','Latest available Indore station AQI, category and observation time.',{},
    (_,ctx)=>getAqi(ctx.signal))
];
