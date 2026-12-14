import { useRef, useState } from "react";
import { awards, eligible, natural, roles, type Ballot, type Profile as Details } from "@/lib/ballot-utils";
import type { OccupantRole, PublicSurveyData } from "@/lib/types";
import { ErrorBox } from "../shared";

export function Profile({ data, ballot, saving, submit, cancel, retry, signingOut }: {
  data: PublicSurveyData; ballot: Ballot | null; saving: boolean; signingOut: boolean;
  submit: (profile: Details, save: boolean) => void; cancel?: () => void; retry: () => void;
}) {
  const [room, setRoom] = useState(ballot?.room || "");
  const [role, setRole] = useState<OccupantRole | "">(ballot?.role || "");
  const [save, setSave] = useState(saving);
  const [validate, setValidate] = useState(false);
  const rules = useRef<HTMLDialogElement>(null);
  const categories = awards(data.categories, role);
  const validRoom = data.settings.rooms.includes(room);
  const empty = categories.find(c => !data.occupants.some(p => eligible(p, c.nominee_pool)));
  const invalid = role && (!categories.length || empty);
  return <form className="stack" inert={signingOut} noValidate onSubmit={e => {
    e.preventDefault();
    if (!validRoom || !role || invalid) {
      setValidate(true);
      requestAnimationFrame(() => document.querySelector<HTMLElement>("#profile-errors")?.focus());
    } else if (rules.current) rules.current.showModal();
    else submit({ room, role }, save);
  }}>
    {(invalid || (validate && (!validRoom || !role))) && <div tabIndex={-1} id="profile-errors">
      <ErrorBox><div className="stack tight">
        {!validRoom && <a href="#room">Select your room.</a>}
        {!role && <a href="#freshman">Choose your role.</a>}
        {invalid && <>{empty ? empty.title + " has no eligible nominees." : "There are no awards for this role."}
          {" "}Please contact the organizer.<button type="button" onClick={retry}>Retry</button></>}
      </div></ErrorBox></div>}
    <label>Your current Room
      <select required id="room" value={room} aria-invalid={validate && !validRoom} onChange={e => setRoom(e.target.value)}>
        <option value="">Select your room</option>
        {[...data.settings.rooms].sort(natural).map(r => <option key={r} value={r}>Room {r}</option>)}
      </select>
    </label>
    <fieldset><legend>I am a</legend><div className="role-options">
      {(["freshman", "bigbrod"] as const).map(r => <label key={r}>
        <input id={r} required type="radio" name="role" checked={role === r} aria-invalid={validate && !role}
          onChange={() => setRole(r)} />{roles[r]}</label>)}
    </div><small>Your role determines which awards you’ll see.</small></fieldset>
    <div><label className="check"><input type="checkbox" checked={save} onChange={e => setSave(e.target.checked)} />
      Save progress on this device</label>
      <small>Anyone using this device could see saved choices for 24 hours. Leave this off on shared devices.</small></div>
    <div className="stack tight">
      {validRoom && role && !invalid && <small role="status">{categories.length} {categories.length === 1 ? "award" : "awards"} for you</small>}
      <button className="primary">{cancel ? "Save changes" : "Start voting"}</button>
      {cancel && <button type="button" onClick={cancel}>Cancel</button>}
    </div>
    {data.settings.enable_second_choice && !ballot && <dialog className="voting-rules" ref={rules}
      aria-labelledby="rules-title" aria-describedby="rules-help">
      <div className="stack">
        <h2 id="rules-title">Voting rules: up to 2 choices</h2>
        <div className="stack tight" id="rules-help">
          <p><span className="choice-badge">1st choice · 2 points</span> Required</p>
          <p><span className="choice-badge second">2nd choice · 1 point</span> Optional</p>
          <p>You can vote for just 1 person, or tap a 2nd person to give them 1 point.</p>
          <small>Tap a selected person again to deselect.</small>
        </div>
        <div className="stack tight">
          <button type="button" className="primary" onClick={() => {
            rules.current?.close();
            if (role) submit({ room, role }, save);
          }}>Got it, start voting</button>
          <button type="button" className="plain" onClick={() => rules.current?.close()}>Back</button>
        </div>
      </div>
    </dialog>}
  </form>;
}
