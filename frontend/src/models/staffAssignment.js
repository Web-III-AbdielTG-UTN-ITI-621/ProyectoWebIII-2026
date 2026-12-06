// Exclusivity is by UID and campus for the whole selected academic term.
export const assignmentFields=['supervisors','delivery','returns','technicians'];
export function otherAssignedCampuses(form,site,uid){
  return (form.sites||[]).filter(other=>other!==site&&assignmentFields.some(field=>form.staff?.[other]?.[field]?.includes(uid)));
}
export function assignmentConflict(form){
  for(const site of form.sites||[])for(const field of assignmentFields)for(const uid of form.staff?.[site]?.[field]||[]){
    const other=otherAssignedCampuses(form,site,uid)[0];
    if(other)return {uid,site,other};
  }
  return null;
}
// Both service stages share a single staff selection. Keep both stored arrays
// for compatibility with existing delivery/return task and notice consumers.
export function combinedDelivery(staff){
  return [...new Set([...(staff?.delivery||[]),...(staff?.returns||[])])];
}
export function normalizeStaff(staff={}){
  return Object.fromEntries(Object.entries(staff).map(([site,value])=>{
    const ids=combinedDelivery(value);
    return [site,{...value,supervisors:value?.supervisors||[],delivery:ids,returns:[...ids],technicians:value?.technicians||[]}];
  }));
}
export function changeStaffAssignment(form,site,field,uid,checked){
  if(!form.sites.includes(site)||!assignmentFields.includes(field))return form;
  if(checked&&otherAssignedCampuses(form,site,uid).length)return form;
  const staff=form.staff?.[site]||{};
  const both=field==='delivery'||field==='returns';
  const ids=both?combinedDelivery(staff):staff[field]||[];
  const next=checked?[...new Set([...ids,uid])]:ids.filter(id=>id!==uid);
  const selection=both?{delivery:next,returns:[...next]}:{[field]:next};
  return {...form,staff:{...form.staff,[site]:{...Object.fromEntries(assignmentFields.map(k=>[k,[]])),...staff,...selection}}};
}
