
// SK - PAGGAWA AT EDIT NG SCHOLARSHIP
// Magkakasama rito ang mga connected na bahagi ng page.

import { useState } from 'react';
import { DEFAULT_REQS, SUGGESTED_REQS, cleanList, nextSuggestion } from './skFunctions';

// WBS 3.1.7 [Frontend] Create and publish scholarship programs
const SKRequirementsEditor = ({ value, onChange }) => {
  const [search, setSearch] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);

  const change = (i, text) =>
    onChange(value.map((r, k) => (k === i ? text : r)));

  const remove = (i) =>
    onChange(value.filter((r, k) => k !== i));

  const add = () =>
    onChange([...value, nextSuggestion(value)]);

  // Existing document lists for autocomplete.
  const allSuggestions = [
    ...new Set([...DEFAULT_REQS, ...SUGGESTED_REQS])
  ];

  const suggestions = allSuggestions.filter((doc) =>
    doc.toLowerCase().includes(search.trim().toLowerCase()) &&
    !value.some((r) =>
      r.trim().toLowerCase() === doc.toLowerCase()
    )
  );

  const alreadyAdded = value.some(
    (r) => r.trim().toLowerCase() === search.trim().toLowerCase()
  );

  // Add a suggested or manually typed document.
  const addDocument = (doc) => {
    const text = doc.trim();

    if (!text) return;

    const exists = value.some(
      (r) => r.trim().toLowerCase() === text.toLowerCase()
    );

    if (exists) return;

    onChange([...value, text]);
    setSearch("");
    setShowSuggestions(false);
  };

  return (
    <div className="reqedit">
      <label>Required documents</label>

      <div
        className="sk-req-search"
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) {
            setShowSuggestions(false);
          }
        }}
      >
        <input
          type="text"
          value={search}
          placeholder="Search or type a document..."
          aria-label="Search required documents"
          onFocus={() => setShowSuggestions(true)}
          onChange={(e) => {
            setSearch(e.target.value);
            setShowSuggestions(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addDocument(search);
            }

            if (e.key === "Escape") {
              setShowSuggestions(false);
            }
          }}
        />

        {showSuggestions && suggestions.length > 0 && (
          <div className="sk-req-suggestions">

            <div className="sk-req-suggestion-heading">
              Suggested documents
            </div>

            {suggestions.map((doc) => (
              <button
                key={doc}
                type="button"
                className="sk-req-option"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => addDocument(doc)}
              >
                <span>{doc}</span>
                <span className="sk-req-plus">+</span>
              </button>
            ))}

          </div>
        )}
      </div>

      {value.map((r, i) => (
        <div key={i} className="reqrow">
          <input
            value={r}
            onChange={(e) => change(i, e.target.value)}
            placeholder="Example: Barangay Indigency"
            aria-label={`Required document ${i + 1}`}
          />

          <button
            type="button"
            className="no sm"
            onClick={() => remove(i)}
            aria-label={`Remove ${r || "document"}`}
          >
            &times;
          </button>
        </div>
      ))}

      <button
        type="button"
        className="addreq"
        onClick={() => search.trim() ? addDocument(search) : add()}
        aria-label="Add a required document"
      >
        <span>+</span> Add document
      </button>
    </div>
  )
}

// Form para gumawa o mag-edit ng scholarship.
const EMPTY = {
  title: "",
  desc: "",
  deadline: "",
  reqs: DEFAULT_REQS
};

// WBS 3.1.7 [Frontend] Create and publish scholarship programs
const SKScholarshipForm = ({
  idPrefix,
  heading,
  intro,
  initial = EMPTY,
  submitLabel,
  onSubmit,
  onCancel
}) => {
  const [title, setTitle] = useState(initial.title);
  const [desc, setDesc] = useState(initial.desc);
  const [deadline, setDeadline] = useState(initial.deadline);
  const [reqs, setReqs] = useState(initial.reqs);

  const handleSubmit = async (e) => {
    e.preventDefault();

    const saved = await onSubmit({
      title: title.trim(),
      desc: desc.trim(),
      deadline,
      reqs: cleanList(reqs)
    });

    if (saved && !onCancel) {
      setTitle(EMPTY.title);
      setDesc(EMPTY.desc);
      setDeadline(EMPTY.deadline);
      setReqs(EMPTY.reqs);
    }
  }

  return (
    <form
      className="card sk-posting-form"
      onSubmit={handleSubmit}
    >
      <div className="sk-posting-header">
        <div>
          <span className="sk-posting-eyebrow">
            SCHOLARSHIP MANAGEMENT
          </span>

          <h3>{heading}</h3>

          {intro && <p className="mut">{intro}</p>}
        </div>
      </div>

      <div className="sk-posting-grid">

        <div className="sk-posting-details">
          <h4>Scholarship details</h4>
          <p className="sk-posting-hint">
            Enter the scholarship information and application deadline.
          </p>

          <div className="sk-posting-field">
            <label htmlFor={`${idPrefix}-title`}>
              Title
            </label>

            <input
              id={`${idPrefix}-title`}
              value={title}
              placeholder="Enter scholarship title"
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="sk-posting-field">
            <label htmlFor={`${idPrefix}-desc`}>
              Description
            </label>

            <textarea
              id={`${idPrefix}-desc`}
              rows="4"
              value={desc}
              placeholder="Enter scholarship description"
              onChange={(e) => setDesc(e.target.value)}
            />
          </div>

          <div className="sk-posting-field">
            <label htmlFor={`${idPrefix}-deadline`}>
              Application deadline
            </label>

            <input
              id={`${idPrefix}-deadline`}
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
            />
          </div>
        </div>

        <div className="sk-posting-requirements">
          <p className="sk-posting-hint">
            Specify the documents students need to submit.
          </p>

          <SKRequirementsEditor
            value={reqs}
            onChange={setReqs}
          />
        </div>

      </div>

      <div className="acts sk-posting-actions">
        {onCancel && (
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
        )}

        <button className="p" type="submit">
          {submitLabel}
        </button>
      </div>
    </form>
  )
}

// Listahan at controls ng scholarships.
// WBS 3.1.7 [Frontend] Create and publish scholarship programs
const SKScholarshipManager = ({
  scholarships,
  apps,
  editId,
  onCreate,
  onOpen,
  onEdit,
  onSaveEdit,
  onCancelEdit,
  onDelete
}) => {
  return (
    <div className="sk-posting-manager">

      <SKScholarshipForm
        idPrefix="new"
        heading="Post a scholarship"
        intro="Students are emailed at their Gmail."
        submitLabel="Post and notify students"
        onSubmit={onCreate}
      />

      <div className="sk-published-heading">
        <div>
          <h3>Published scholarships</h3>
          <p className="mut">
            View and manage existing scholarship postings.
          </p>
        </div>

        <span className="sk-posting-count">
          {scholarships.length} postings
        </span>
      </div>

      <div className="sk-published-list">

        {scholarships.map((x) => editId === x.id ? (
          <SKScholarshipForm
            key={x.id}
            idPrefix="edit"
            heading="Edit scholarship"
            initial={x}
            submitLabel="Save changes"
            onSubmit={(values) => onSaveEdit(x.id, values)}
            onCancel={onCancelEdit}
          />
        ) : (
          <div
            key={x.id}
            className="card clk sk-published-card"
            onClick={() => onOpen(x.id)}
            title="Open the applications for this scholarship"
          >
            <div className="sk-published-top">
              <div>
                <h3>{x.title}</h3>

                <p className="mut sk-published-description">
                  {x.desc}
                </p>
              </div>

              <div className="acts sk-published-actions">
                <button
                  className="sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    onEdit(x.id);
                  }}
                >
                  Edit
                </button>

                <button
                  className="no sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(x.id);
                  }}
                >
                  Delete
                </button>
              </div>
            </div>

            <div className="sk-published-meta">
              <span>
                Deadline: <strong>{x.deadline}</strong>
              </span>

              <span>
                <strong>
                  {apps.filter((a) => a.sid === x.id).length}
                </strong> applicants
              </span>
            </div>

            <div className="rl">
              {x.reqs.map((r) => (
                <span key={r} className="chip">
                  {r}
                </span>
              ))}
            </div>
          </div>
        ))}

      </div>
    </div>
  )
}

// Ginagamit ng ibang page ang mga component na ito.
export {
  SKRequirementsEditor,
  SKScholarshipForm,
  SKScholarshipManager
};
