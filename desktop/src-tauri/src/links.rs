//! Links that open the app: vawes://egyutt/12 opens "listen along" with user 12.
//! Any website can open such a link, so only this one kind works and it plays nothing by itself.

const START: &str = "vawes://egyutt/";

/// The page to open, if the app was started by such a link.
pub fn page_from(args: impl IntoIterator<Item = String>) -> Option<String> {
    args.into_iter().find_map(|arg| {
        let user = arg.strip_prefix(START)?.trim_end_matches('/');
        let valid = (1..=12).contains(&user.len()) && user.bytes().all(|letter| letter.is_ascii_digit());
        valid.then(|| format!("/egyutt/{user}"))
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn open(link: &str) -> Option<String> {
        page_from(["vawes-desktop.exe".to_string(), link.to_string()])
    }

    #[test]
    fn only_listen_along_links_work() {
        assert_eq!(open("vawes://egyutt/12"), Some("/egyutt/12".into()));
        assert_eq!(open("vawes://egyutt/12/"), Some("/egyutt/12".into()));
        assert_eq!(open("vawes://egyutt/"), None);
        assert_eq!(open("vawes://egyutt/../admin"), None);
        assert_eq!(open("vawes://admin/1"), None);
        assert_eq!(open("https://vawes.app/egyutt/12"), None);
    }
}
