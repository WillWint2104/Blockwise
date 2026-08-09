"use client";
const groups=[
 {section:"01  Foundations",items:["Welcome","What is a relationship?","Reading a graph"]},
 {section:"02  Linear relationships",items:["Gradient and change","Writing an equation","Practice"]},
 {section:"03  Check your learning",items:["Knowledge check","Reflection"]},
];
export function CourseNav({open,toggle}:{open:boolean;toggle:()=>void}){
 return <aside className={"course-nav "+(!open?"collapsed":"")}>
  <button className="nav-handle" onClick={toggle} aria-label="Toggle outline">{open ? "\u203a" : "\u2039"}</button>
  {open&&<><div className="nav-title"><div><span className="eyebrow">COURSE OUTLINE</span><strong>8 lessons</strong></div><button>{"\u2022\u2022\u2022"}</button></div>
  <div className="progress-card"><div><span>Course progress</span><strong>50%</strong></div><div className="progress-track"><i/></div></div>
  <nav>{groups.map((group,gi)=><div className="nav-section" key={group.section}>
   <button className="section-title"><span>{group.section}</span><i>{"\u2303"}</i></button>
   {group.items.map((item,ii)=>{const active=gi===1&&ii===0,done=gi===0;return <button className={"nav-page "+(active?"active":"")} key={item}><i>{done ? "\u2713" : active ? "4":gi===1?ii+4:ii+7}</i><span>{item}</span>{active && <b>{"\u2022\u2022\u2022"}</b>}</button>})}
  </div>)}</nav><button className="add-page">+ Add lesson</button></>}
 </aside>
}
