// The calendar engine is shared with the desktop app: storage, parsing and planning.
import State from '../../desktop/calendar-state.cjs';
import Lifecycle from '../../preview/source-lifecycle.cjs';
import Import from '../../preview/import-plan.cjs';
import Inbox from '../../preview/inbox.cjs';
import Capture from '../../preview/inline-capture.cjs';
import Store from '../../preview/browser-store.cjs';
import Backup from '../../preview/backup.cjs';
import Exporter from '../../preview/calendar-export.cjs';
import '../../preview/calendar-source.js';
globalThis.FriSourceLifecycle=Lifecycle;
export const parseICS=(text,options)=>window.FriCalendarSource.parseCalendar(text,options);
export {State,Lifecycle,Import,Inbox,Capture,Store,Backup,Exporter};
