import { useEffect,useRef,useState } from 'react';
import { useAuth } from '../controllers/useAuth';
import { getUsers,changeUser,verifyUserEmail,roleLabels,downloadUserReport } from '../models/administrationModel';import AdminModal from '../components/AdminModal';
import '../styles/administration.css';
const key=v=>String(v??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const access=r=>!r.authExists||r.authDisabled||(r.profileExists&&!r.active)?'inactive':!r.emailVerified?'pending':'active';
const accessLabel=r=>!r.authExists?'Sin cuenta':r.authDisabled||(r.profileExists&&!r.active)?'Inactivo':!r.emailVerified?'Sin verificar':'Activo';
const canVerify=r=>r.authExists&&!r.authDisabled&&!r.emailVerified&&Boolean(r.email);
export default function Users(){
  const {user}=useAuth();
  const [records,setRecords]=useState([]),[search,setSearch]=useState(''),[role,setRole]=useState('all'),[status,setStatus]=useState('all');
  const [selected,setSelected]=useState(null),[edit,setEdit]=useState(null),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
  const [verifying,setVerifying]=useState(false);
  const [listError,setListError]=useState(''),[baseline,setBaseline]=useState(null);
  const mutation=useRef(false);
  const [reportBusy,setReportBusy]=useState(false);
  const [reportError,setReportError]=useState('');
  useEffect(()=>{
    if(busy)return;
    let active=true,pending=false;
    async function refreshList(){
      if(!active||pending||mutation.current||document.visibilityState==='hidden')return;
      pending=true;
      try{
        const data=await getUsers();
        if(active&&!mutation.current){setRecords(data);setListError('');}
      }catch(e){if(active&&!mutation.current)setListError(e.message);}
      finally{pending=false;if(active&&!mutation.current)setLoading(false);}
    }
    refreshList();
    const timer=window.setInterval(refreshList,15000);
    window.addEventListener('focus',refreshList);
    document.addEventListener('visibilitychange',refreshList);
    return()=>{active=false;window.clearInterval(timer);window.removeEventListener('focus',refreshList);document.removeEventListener('visibilitychange',refreshList);};
  },[busy]);
  const current=records.find(r=>r.uid===selected);
  const visible=records.filter(r=>(role==='all'||r.role===role)&&(status==='all'||(status==='unverified'?canVerify(r):access(r)===status))&&key(`${r.name} ${r.email} ${r.studentNumber}`).includes(key(search.trim())));
  const changed=Boolean(edit&&baseline&&(baseline.role!==edit.role||baseline.active!==edit.active));
  const conflict=Boolean(changed&&current&&baseline&&(current.role!==baseline.role||current.active!==baseline.active));
  useEffect(()=>{
    if(busy||!selected)return;
    if(!current){setSelected(null);setEdit(null);setBaseline(null);return;}
    if(!changed&&baseline&&(current.role!==baseline.role||current.active!==baseline.active)){
      const next={role:current.role,active:current.active};setBaseline(next);setEdit(next);
    }
  },[busy,selected,current,baseline,changed]);
  const canEdit=Boolean(current&&current.uid!==user?.uid&&current.authExists&&current.emailVerified&&!current.authDisabled);
  const showVerify=Boolean(current&&current.uid!==user?.uid&&canVerify(current));
  function close(){if(busy)return;if(changed&&!window.confirm('¿Descartar los cambios sin guardar?'))return;setSelected(null);setEdit(null);setBaseline(null);setError('');}
  async function report(){
  setReportBusy(true);
  setReportError('');

  try{
    await downloadUserReport(role,status,search);
  }catch(e){
    setReportError(e.message);
  }finally{
    setReportBusy(false);
  }
}
  function open(r){const next={role:r.role,active:r.active};setSelected(r.uid);setEdit(next);setBaseline(next);setError('');setMessage('');}
  async function save(e){e.preventDefault();if(!canEdit||!changed||conflict||busy||mutation.current)return;if(!window.confirm('¿Guardar los cambios de acceso de este usuario?'))return;mutation.current=true;setBusy(true);setError('');setMessage('');try{await changeUser(current.uid,edit);setRecords(await getUsers());setSelected(null);setEdit(null);setBaseline(null);setMessage('Cambios guardados.');}catch(e){setError(e.message);}finally{mutation.current=false;setBusy(false);}}
  async function verify(){if(busy||mutation.current||!showVerify)return;const target=current;mutation.current=true;setBusy(true);setVerifying(true);setError('');setMessage('');try{await verifyUserEmail(target.uid,{email:target.email});const updated=await getUsers();setRecords(updated);const r=updated.find(x=>x.uid===target.uid);if(r){const next={role:r.role,active:r.active};setBaseline(next);setEdit(next);}setMessage('Usuario verificado');}catch(e){setError(e.message);}finally{mutation.current=false;setVerifying(false);setBusy(false);}}
  return <section className="admin-page"><header className="admin-heading"><div><h1>Usuarios</h1><p className="secondary-text">Administra los roles y el acceso al portal.</p></div></header>
    {listError&&<p role="status" className="admin-error">No se pudo actualizar la lista de usuarios. Se intentará nuevamente.</p>}
    {error&&!current&&<p role="alert" className="admin-error">{error}</p>}{message&&!current&&<p className="note" role="status">{message}</p>}
    {!loading&&<div className="admin-stats users-stats verification-stats">{[['Total de usuarios',records.length,'all'],['Activos',records.filter(r=>access(r)==='active').length,'active'],['Inactivos',records.filter(r=>access(r)==='inactive').length,'inactive'],['Pendientes',records.filter(r=>access(r)==='pending').length,'pending']].map(([label,n,k])=><button key={k} type="button" className={`admin-stat${status===k?' is-current':''}`} aria-pressed={status===k} onClick={()=>setStatus(k)}><span>{label}</span><strong>{n}</strong></button>)}</div>}
    <div className="admin-actions">
  <button
    type="button"
    className="secondary-action"
    disabled={reportBusy || loading}
    onClick={report}
  >
    {reportBusy ? 'Generando…' : 'Generar reporte'}
  </button>
</div>

{reportError && (
  <p role="alert" className="admin-error">
    {reportError}
  </p>
)}
    <div className="admin-filters"><input aria-label="Buscar usuario" placeholder="Buscar por nombre o correo…" value={search} onChange={e=>setSearch(e.target.value)}/><select aria-label="Filtrar rol" value={role} onChange={e=>setRole(e.target.value)}><option value="all">Todos los roles</option>{Object.entries(roleLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select><select aria-label="Filtrar acceso" value={status} onChange={e=>setStatus(e.target.value)}><option value="all">Todos los estados</option><option value="active">Activo</option><option value="inactive">Inactivo</option><option value="pending">Pendiente</option><option value="unverified">Correo sin verificar</option></select></div>
    {loading ? (
  <p className="note">Cargando usuarios...</p>
) : (
  <div className="admin-table-wrap">
    <table className="admin-table">
      <thead>
        <tr>
          <th>Usuario</th>
          <th>Rol</th>
          <th>Acceso</th>
          <th>Acción</th>
        </tr>
      </thead>

      <tbody>
        {visible.map(r => (
          <tr key={r.uid}>

            <td>
              <strong className="admin-user-name">
                {r.name}
              </strong>
              <small className="admin-user-email">
                {r.email || 'Sin correo registrado'}
                {r.uid === user?.uid ? ' · Tu cuenta' : ''}
              </small>
            </td>

            <td>
              <span className={`application-badge role-${r.profileExists ? r.role : 'student'}`}>
                {r.profileExists
                  ? roleLabels[r.role] || 'Sin rol'
                  : 'Estudiante'}
              </span>
            </td>

            <td>
              <span className={`application-badge access-${access(r)}`}>
                {accessLabel(r)}
              </span>
            </td>

            <td>
              <div className="admin-user-actions">
                <button
                  type="button"
                  className="application-review-button"
                  onClick={() => open(r)}
                >
                  Ver
                </button>
              </div>
            </td>

          </tr>
        ))}
      </tbody>
    </table>

    {!visible.length && (
      <p className="admin-empty">
        No se encontraron usuarios.
      </p>
    )}
  </div>
)}
    {current&&edit&&<AdminModal busy={busy} label="Detalle del usuario" onClose={close}>
      {error&&<p role="alert" className="admin-error">{error}</p>}{message&&<p className="note" role="status">{message}</p>}
      <div className="admin-detail"><div className="admin-section-heading"><h2>{current.name}</h2></div><dl className="admin-detail-grid"><dt>Correo</dt><dd>{current.email||'Sin correo registrado'}</dd><dt>Verificación</dt><dd>{!current.authExists?'Sin cuenta de acceso':current.emailVerified?'Correo verificado':'Correo sin verificar'}</dd><dt>Acceso</dt><dd>{accessLabel(current)}</dd>{current.studentNumber&&<><dt>Carné</dt><dd>{current.studentNumber}</dd></>}</dl>

      </div>
      <form className="admin-editor admin-user-editor" onSubmit={save}>
      {conflict&&<p role="alert" className="admin-error">El rol o acceso de este usuario cambió. Cierra y vuelve a abrir el detalle antes de guardar.</p>}
      {current.uid===user?.uid?<p className="note">No puedes modificar tu propio rol o acceso.</p>:!current.authExists?<p className="note">La cuenta de acceso no existe.</p>:!current.emailVerified?<p className="note">Verifica el correo antes de modificar el rol o acceso.</p>:current.authDisabled?<p className="note">La cuenta está deshabilitada en Firebase Authentication.</p>:<div className="admin-form-grid"><label>Rol<select value={edit.role} onChange={e=>setEdit(old=>({...old,role:e.target.value}))}>{Object.entries(roleLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label>Acceso al portal<select value={edit.active?'active':'inactive'} onChange={e=>setEdit(old=>({...old,active:e.target.value==='active'}))}><option value="active">Activo</option><option value="inactive">Inactivo</option></select></label></div>}
      <div className="admin-actions"><button type="submit" className="primary-button" disabled={busy||!canEdit||!changed||conflict}>{busy&&!verifying?'Guardando…':'Guardar cambios'}</button>{showVerify&&<button type="button" className="secondary-action" disabled={busy} onClick={verify}>{verifying?'Verificando…':'Verificar'}</button>}</div>
      </form>
    </AdminModal>}
  </section>;

}
