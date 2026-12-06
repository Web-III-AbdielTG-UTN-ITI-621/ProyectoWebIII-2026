import { useLayoutEffect,useRef } from 'react';

// Native modal dialog: top layer, focus containment and inert background.
export default function AdminModal({children,onClose,busy=false,label,wide=false}){
  const ref=useRef(null),closeRef=useRef(onClose);closeRef.current=onClose;
  const busyRef=useRef(busy);busyRef.current=busy;
  useLayoutEffect(()=>{
    const dialog=ref.current,root=document.documentElement,body=document.body;
    const previous=document.activeElement,x=window.scrollX,y=window.scrollY;
    const oldOverflow=root.style.overflow,oldPadding=body.style.paddingRight;
    const gap=Math.max(0,window.innerWidth-root.clientWidth);
    const padding=parseFloat(getComputedStyle(body).paddingRight)||0;
    root.style.overflow='hidden';
    // Compensate only if the scrollbar gutter actually disappeared.
    const lost=Math.max(0,gap-(window.innerWidth-root.clientWidth));
    if(lost)body.style.paddingRight=`${padding+lost}px`;
    dialog.showModal();
    return ()=>{if(dialog.open)dialog.close();root.style.overflow=oldOverflow;body.style.paddingRight=oldPadding;if(previous?.isConnected)previous.focus({preventScroll:true});window.scrollTo({left:x,top:y,behavior:'instant'});};
  },[]);
  function requestClose(){if(!busyRef.current)closeRef.current();}
  return <dialog ref={ref} className={`admin-modal${wide?' admin-modal-wide':''}`} aria-label={label} onCancel={e=>{e.preventDefault();requestClose();}} onClick={e=>{if(e.target!==ref.current)return;const r=ref.current.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)requestClose();}}><button type="button" className="admin-modal-close" aria-label="Cerrar ventana" disabled={busy} onClick={requestClose}><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18" /></svg></button>{children}</dialog>;
}
