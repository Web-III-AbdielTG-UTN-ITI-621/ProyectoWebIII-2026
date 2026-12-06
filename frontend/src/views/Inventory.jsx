import { useEffect,useState } from 'react';
import { useAuth } from '../controllers/useAuth';
import { getInventory,addEquipment,editEquipment,downloadInventoryReport,stateLabels,conditionLabels,groupedState,matchesState } from '../models/administrationModel';
import { campusLabels,canonicalCampus,campusLabel,matchesCampus } from '../models/campusCatalog';
import AdminModal from '../components/AdminModal';
import '../styles/administration.css';
const empty=()=>({assetCode:'',serialNumber:'',brand:'',model:'',processor:'',ramGB:16,storageGB:256,storageType:'SSD',campus:'',condition:'good',status:'available',reason:'',notes:'',accessories:{charger:true,case:true,mouse:false}});
const editable=r=>!r.currentLoanId&&!['reserved','loaned'].includes(r.status);
const tone=r=>r.status==='available'?'positive':r.status==='loaned'?'neutral':'attention';
const searchKey=v=>String(v??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
function EquipmentForm({record,busy,onSave,onDirty}){
  const [data,setData]=useState(()=>record?{...empty(),...record,campus:canonicalCampus(record.campus),accessories:{...empty().accessories,...record.accessories}}:empty());
  const set=(key,value)=>{onDirty();setData(old=>({...old,[key]:value}));};
  const field=(label,key,options={})=><label>{label}<input value={data[key]} onChange={e=>set(key,e.target.value)} required {...options}/></label>;
  const numeric=(label,key,min,max)=><label>{label}<input type="number" min={min} max={max} value={data[key]} onChange={e=>set(key,e.target.value===''?'':Number(e.target.value))} required/></label>;
  return <form className="admin-editor" onSubmit={e=>{e.preventDefault();onSave(data);}}>
    <div className="admin-section-heading"><h2>{record?'Editar equipo':'Agregar equipo'}</h2></div>
    <div className="admin-form-grid">
      {field('Código de activo','assetCode',{maxLength:32,readOnly:!!record})}{field('Número de serie','serialNumber',{maxLength:64,readOnly:!!record})}
      {field('Marca','brand',{maxLength:60})}{field('Modelo','model',{maxLength:100})}{field('Procesador','processor',{maxLength:100})}<label>Sede<select required value={data.campus} onChange={e=>set('campus',e.target.value)}><option value="" disabled>Selecciona una sede</option>{Object.entries(campusLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
      {numeric('Memoria RAM (GB)','ramGB',2,128)}{numeric('Almacenamiento (GB)','storageGB',32,8192)}
      <label>Tipo de almacenamiento<select value={data.storageType} onChange={e=>set('storageType',e.target.value)}><option>SSD</option><option>HDD</option></select></label>
      <label>Condición<select value={data.condition} onChange={e=>set('condition',e.target.value)}>{Object.entries(conditionLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
      {record&&<label>Estado<select value={data.status} onChange={e=>set('status',e.target.value)}>{['available','maintenance','out_of_service'].map(k=><option value={k} key={k}>{stateLabels[k]}</option>)}</select></label>}
      {record&&data.status!=='available'&&<label>Motivo<input value={data.reason} onChange={e=>set('reason',e.target.value)} maxLength={500} required/></label>}
    </div>
    <fieldset className="admin-accessories"><legend>Accesorios</legend>{Object.entries({charger:'Cargador',case:'Estuche',mouse:'Ratón'}).map(([k,v])=><label key={k}><input type="checkbox" checked={data.accessories[k]} onChange={e=>set('accessories',{...data.accessories,[k]:e.target.checked})}/>{v}</label>)}</fieldset>
    <label>Observaciones (opcional)<textarea rows={2} maxLength={500} value={data.notes} onChange={e=>set('notes',e.target.value)}/></label>
    <button className="primary-button" disabled={busy}>{busy?'Guardando…':'Guardar equipo'}</button>
  </form>;
}
export default function Inventory(){
  const {profile}=useAuth();const admin=profile?.role==='administrator';
  const [records,setRecords]=useState([]);const [loading,setLoading]=useState(true);const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [message,setMessage]=useState('');const [filter,setFilter]=useState('all');const [campus,setCampus]=useState('all');const [search,setSearch]=useState('');const [selected,setSelected]=useState('');const [editing,setEditing]=useState(null);const [dirty,setDirty]=useState(false);
  async function refresh(){setRecords(await getInventory());}
  useEffect(()=>{let active=true;getInventory().then(data=>{if(active)setRecords(data);}).catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[]);
  const current=records.find(r=>r.id===selected);const campusRecords=records.filter(r=>matchesCampus(r.campus,campus));const rows=campusRecords.filter(r=>matchesState(r.status,filter)&&searchKey(`${r.assetCode} ${r.brand} ${r.model} ${r.serialNumber}`).includes(searchKey(search.trim())));
  const stats=[['all','Total de equipos',campusRecords.length,'neutral'],['available','Disponibles',campusRecords.filter(r=>r.status==='available').length,'positive'],['loaned','En préstamo',campusRecords.filter(r=>r.status==='loaned').length,'neutral'],['unavailable','No disponibles',campusRecords.filter(r=>matchesState(r.status,'unavailable')).length,'attention']];
  function choose(value){setFilter(value);}
  function close(){if(busy)return;if(dirty&&!window.confirm('¿Descartar los cambios sin guardar?'))return;setSelected('');setEditing(null);setDirty(false);setError('');}
  function startEdit(id){setDirty(false);setError('');setEditing(id);}
  async function report(){setBusy(true);setError('');setMessage('');try{await downloadInventoryReport(filter,search,campus);}catch(e){setError(e.message);}finally{setBusy(false);}}
  async function operate(action){setBusy(true);setError('');setMessage('');try{await action();await refresh();}catch(e){setError(e.message);}finally{setBusy(false);}}
  function save(data){operate(async()=>{if(editing==='new'){const saved=await addEquipment(data);setSelected(saved.id);}else await editEquipment(editing,data);setEditing(null);setDirty(false);setMessage('Equipo guardado.');});}
  return <section className="admin-page">
    <header className="admin-heading"><div><h1>Inventario</h1><p className="secondary-text">{admin?'Administra los equipos destinados al préstamo estudiantil.':'Consulta los equipos disponibles para préstamo.'}</p></div>{admin&&<div className="admin-actions"><button type="button" className="secondary-action" disabled={busy||loading} onClick={report}>{busy&&!editing?'Generando…':'Generar reporte'}</button><button className="primary-button" disabled={busy||loading} onClick={()=>{setSelected('');startEdit('new');}}>Agregar equipo</button></div>}</header>
    {error&&!editing&&!current&&<p className="admin-error" role="alert">{error}</p>}{message&&<p className="note" role="status">{message}</p>}
    {admin&&!loading&&<div className="admin-stats">{stats.map(([key,label,n,color])=><button key={key} type="button" aria-pressed={filter===key} className={`admin-stat ${color}${filter===key?' is-current':''}`} onClick={()=>choose(key)}><span>{label}</span><strong>{n}</strong></button>)}</div>}
    <div className="admin-filters inventory-filters"><input aria-label="Buscar equipo" maxLength={200} placeholder="Buscar por activo, modelo o serie…" value={search} onChange={e=>setSearch(e.target.value)}/><select aria-label="Filtrar por sede" value={campus} onChange={e=>setCampus(e.target.value)}><option value="all">Todas las sedes</option>{Object.entries(campusLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select>{admin&&<select aria-label="Filtrar equipos" value={filter} onChange={e=>choose(e.target.value)}><option value="all">Todos los estados</option><option value="available">Disponible</option><option value="reserved">Reservado</option><option value="loaned">En préstamo</option><option value="maintenance">En mantenimiento</option><option value="out_of_service">Fuera de servicio</option><option value="unavailable">No disponibles (todos)</option></select>}</div>
    {loading?<p className="note">Cargando inventario…</p>:<div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Activo</th><th>Equipo</th><th>Estado</th><th><span className="admin-sr-only">Acción</span></th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td>{r.assetCode}</td><td>{r.brand} {r.model}</td><td><span className={`admin-status ${tone(r)}`}>{groupedState(r.status)}</span></td><td><button type="button" className="admin-text-action" onClick={()=>{setSelected(r.id);setEditing(null);setDirty(false);setError('');}}>Ver</button></td></tr>)}</tbody></table>{!rows.length&&<p className="admin-empty">{records.length?'No hay equipos que coincidan con la búsqueda.':'No hay equipos registrados.'}</p>}</div>}
    {(current||editing)&&<AdminModal busy={busy} onClose={close} label={editing==='new'?'Agregar equipo':editing?'Editar equipo':'Detalle del equipo'}>{error&&<p className="admin-error" role="alert">{error}</p>}{current&&!editing&&<section className="admin-detail"><div className="admin-section-heading"><h2>{current.brand} {current.model}</h2></div><p className="note">Activo {current.assetCode}</p><dl className="admin-detail-grid"><dt>Estado</dt><dd className={tone(current)}>{stateLabels[current.status]}</dd>{current.reason&&<><dt>Motivo</dt><dd>{current.reason}</dd></>}<dt>Número de serie</dt><dd>{current.serialNumber}</dd><dt>Procesador</dt><dd>{current.processor}</dd><dt>Memoria RAM</dt><dd>{current.ramGB} GB</dd><dt>Almacenamiento</dt><dd>{current.storageGB} GB {current.storageType}</dd><dt>Condición</dt><dd>{conditionLabels[current.condition]}</dd><dt>Sede</dt><dd>{campusLabel(current.campus)}</dd><dt>Accesorios</dt><dd>{Object.entries({charger:'Cargador',case:'Estuche',mouse:'Ratón'}).filter(([k])=>current.accessories?.[k]).map(([,v])=>v).join(', ')||'Ninguno'}</dd><dt>Préstamos registrados</dt><dd>{current.totalLoans}</dd>{current.notes&&<><dt>Observaciones</dt><dd>{current.notes}</dd></>}</dl>{admin&&editable(current)&&<button className="secondary-action" disabled={busy} onClick={()=>startEdit(current.id)}>Editar equipo</button>}</section>}
    {admin&&editing&&<EquipmentForm key={editing} record={editing==='new'?null:current} busy={busy} onSave={save} onDirty={()=>setDirty(true)}/>}</AdminModal>}
  </section>;
}
