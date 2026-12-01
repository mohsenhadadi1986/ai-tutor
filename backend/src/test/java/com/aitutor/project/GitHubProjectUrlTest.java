package com.aitutor.project;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class GitHubProjectUrlTest {

    @Test
    void parsesOwnerRepoAndBranch() {
        var repo = GitHubProjectUrl.parse("https://github.com/octocat/Hello-World");
        assertEquals("octocat", repo.owner());
        assertEquals("Hello-World", repo.repo());
        assertEquals("main", repo.branch());
        assertTrue(repo.archiveUri().toString().contains("octocat/Hello-World"));
        assertEquals("dev", GitHubProjectUrl.parse("https://github.com/octocat/Hello-World/tree/dev").branch());
    }

    @Test
    void rejectsPrivateLookingOrNonGithubUrls() {
        assertThrows(ProjectImportException.class, () -> GitHubProjectUrl.parse("http://github.com/octocat/demo"));
        assertThrows(ProjectImportException.class, () -> GitHubProjectUrl.parse("https://gitlab.com/octocat/demo"));
        assertThrows(ProjectImportException.class, () -> GitHubProjectUrl.parse("git@github.com:octocat/demo.git"));
    }
}
