//! Ordinata in a web page.
//!
//! The page sends readings; this writes them out as the project and tables a person would
//! have written, and loads them the ordinary way. Every number the page shows is one that
//! [`ordinata_core::solve`] returned.

use std::cell::RefCell;
use std::error::Error;
use std::fmt::Write as _;
use std::fs;
use std::path::Path;

use ordinata_core::{build_bundle, load_project, solve, Problem, Solution};
use serde::Deserialize;
use serde_json::{json, Value};
use time::OffsetDateTime;

type Outcome<T> = Result<T, Box<dyn Error>>;

thread_local! {
    static MESSAGE: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

/// What the page asks for.
#[derive(Deserialize)]
struct Request {
    title: String,
    x: Vec<f64>,
    y: Vec<f64>,
    /// The standard uncertainty of each reading.
    u: Vec<f64>,
    /// 0 fits a constant, 1 a line, 2 and 3 curves.
    degree: u8,
    /// Where to give the fitted value and its uncertainty.
    at: Vec<f64>,
    /// Whether to build the written report too.
    report: bool,
}

/// Load the readings with `x` measured from `origin`. The constant term is then the fitted
/// value at `origin`, so its uncertainty takes the terms' correlations into account.
fn problem(request: &Request, origin: f64) -> Outcome<Problem> {
    const TERMS: [&str; 4] = ["constant", "x", "x2", "x3"];
    let terms = usize::from(request.degree.min(3)) + 1;
    let mut design = format!("observation_id,{}\n", TERMS[..terms].join(","));
    let mut observations = String::from("observation_id,value,standard_error\n");
    for (i, ((x, y), u)) in request.x.iter().zip(&request.y).zip(&request.u).enumerate() {
        write!(design, "r{i:05}")?;
        for power in 0..terms {
            write!(design, ",{}", (x - origin).powi(i32::try_from(power)?))?;
        }
        design.push('\n');
        writeln!(observations, "r{i:05},{y},{u}")?;
    }
    let project = json!({
        "schemaVersion": 1,
        "title": request.title,
        "description": format!("{} readings, fitted by weighted least squares.", request.x.len()),
        "designCsv": "design.csv",
        "observationsCsv": "observations.csv",
        "regularization": { "mode": "explicit", "lambda": 0.0 },
        "uncertainty": { "method": "analytic", "confidenceLevel": 0.95 },
        "assumptions": [
            "The readings' errors are independent, with the standard uncertainties given.",
            "The values of x are exact."
        ],
        "limitations": ["The fit describes the range of x that was measured."],
    });
    let folder = Path::new("/fit");
    fs::create_dir_all(folder)?;
    fs::write(folder.join("design.csv"), design)?;
    fs::write(folder.join("observations.csv"), observations)?;
    fs::write(folder.join("project.json"), serde_json::to_vec(&project)?)?;
    Ok(load_project(&folder.join("project.json"))?)
}

fn described(solution: &Solution) -> Value {
    json!({
        "estimates": solution.estimates,
        "uncertainties": solution.analytic.standard_errors,
        "refused": solution.analytic.reason,
        "fitted": solution.predictions,
        "residuals": solution.residuals,
        "standardized": solution.standardized_residuals,
        "freedom": solution.residual_dof,
        "rss": solution.weighted_rss,
        "reducedChiSquare": solution.reduced_chi_square,
        "warnings": solution.warnings.iter().map(|w| json!([w.code, w.message])).collect::<Vec<_>>(),
    })
}

fn fit(request: &Request) -> Outcome<Value> {
    let main = problem(request, 0.0)?;
    let solution = solve(&main)?;
    let mut reply = described(&solution);
    // Terms are kept in name order: constant, x, x2, x3.
    let mut line = Vec::new();
    if solution.analytic.standard_errors.len() == solution.estimates.len() {
        for &x in &request.at {
            let there = solve(&problem(request, x)?)?;
            line.push(json!([
                x,
                there.estimates[0],
                there.analytic.standard_errors.first()
            ]));
        }
    }
    reply["line"] = Value::Array(line);
    if request.report {
        let bundle = build_bundle(&main, &solution, OffsetDateTime::now_utc())?;
        let page = bundle.member("report.html").unwrap_or_default();
        reply["report"] = Value::String(String::from_utf8_lossy(page).into_owned());
    }
    Ok(reply)
}

/// Room for a message of `length` bytes. The page writes the request there.
#[no_mangle]
pub extern "C" fn room(length: usize) -> *mut u8 {
    MESSAGE.with_borrow_mut(|message| {
        *message = vec![0; length];
        message.as_mut_ptr()
    })
}

/// Answer the request, leaving the answer in its place. Returns its length.
#[no_mangle]
pub extern "C" fn answer() -> usize {
    let message = MESSAGE.take();
    let reply = serde_json::from_slice(&message)
        .map_err(Into::into)
        .and_then(|request| fit(&request))
        .unwrap_or_else(|error| json!({ "error": error.to_string() }));
    MESSAGE.with_borrow_mut(|message| {
        *message = reply.to_string().into_bytes();
        message.len()
    })
}

/// Where the answer is.
#[no_mangle]
pub extern "C" fn message() -> *const u8 {
    MESSAGE.with_borrow(Vec::as_ptr)
}
