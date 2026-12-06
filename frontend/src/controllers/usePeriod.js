import {useEffect,useState} from 'react';
import {subscribePeriod,signature,refreshPeriod,getPublicPeriod} from './periodLive.js';
export {refreshPeriod,getPublicPeriod};
export function usePeriod(){const [state,setState]=useState({data:null,error:''});useEffect(()=>subscribePeriod(setState),[]);return state;}
export {signature};
export * from '../models/periodPresentation.js';
