import { dateRange,scheduleDays,weekdayLabel,timeLabel,validTime,termLabel } from '../models/periodPresentation';
import '../styles/periods.css';
export default function ScheduleHours({title,schedule,academicTerm,showRange=true}){
  if(!schedule)return null;
  const days=scheduleDays(schedule).filter(d=>d.enabled&&validTime(d.openingTime)&&validTime(d.closingTime)&&d.openingTime<d.closingTime);
  if(!days.length)return null;
  return <section className="schedule-hours"><h3>{title}</h3>{academicTerm&&<p className="note">{termLabel(academicTerm)}</p>}{showRange&&<p className="secondary-text">{dateRange(schedule.startDate,schedule.endDate)}</p>}<dl>{days.map(d=><div key={d.date}><dt>{weekdayLabel(d.date)}</dt><dd>{timeLabel(d.openingTime)} – {timeLabel(d.closingTime)}</dd></div>)}</dl></section>;
}
