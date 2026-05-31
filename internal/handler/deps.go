package handler

import (
	"os"
	"os/exec"
	"path/filepath"
	"strings"

	"github.com/gin-gonic/gin"
)

const DepsDir = "./deps"

func ListDeps(c *gin.Context) {
	results := map[string]interface{}{}

	// Node.js deps
	nodeModules := filepath.Join(DepsDir, "node_modules")
	if info, err := os.Stat(nodeModules); err == nil && info.IsDir() {
		pkgs := []gin.H{}
		entries, err := os.ReadDir(nodeModules)
		if err == nil {
			for _, e := range entries {
				if strings.HasPrefix(e.Name(), ".") {
					continue
				}
				pkgPath := filepath.Join(nodeModules, e.Name(), "package.json")
				if _, err := os.Stat(pkgPath); err == nil {
					pkgs = append(pkgs, gin.H{"name": e.Name(), "type": "node"})
					continue
				}
				// scoped package (@org/pkg)
				if strings.HasPrefix(e.Name(), "@") {
					scopedDir := filepath.Join(nodeModules, e.Name())
					if scopedEntries, err := os.ReadDir(scopedDir); err == nil {
						for _, se := range scopedEntries {
							pkgPath2 := filepath.Join(scopedDir, se.Name(), "package.json")
							if _, err2 := os.Stat(pkgPath2); err2 == nil {
								pkgs = append(pkgs, gin.H{"name": e.Name() + "/" + se.Name(), "type": "node"})
							}
						}
					}
				}
			}
		}
		results["node"] = pkgs
	} else {
		results["node"] = []interface{}{}
	}

	// Python deps - list from site-packages
	pySite := filepath.Join(DepsDir, "lib")
	if info, err := os.Stat(pySite); err == nil && info.IsDir() {
		pyPkgs := []gin.H{}
		filepath.Walk(pySite, func(path string, d os.FileInfo, err error) error {
			if err != nil || d.IsDir() == false {
				return nil
			}
			if strings.HasSuffix(d.Name(), ".dist-info") {
				pkgName := strings.TrimSuffix(d.Name(), ".dist-info")
				pyPkgs = append(pyPkgs, gin.H{"name": pkgName, "type": "python"})
			}
			return nil
		})
		results["python"] = pyPkgs
	} else {
		results["python"] = []interface{}{}
	}

	// Check runtimes
	runtimes := gin.H{}
	if out, err := exec.Command("node", "--version").Output(); err == nil {
		runtimes["node"] = strings.TrimSpace(string(out))
	}
	pythonCmd := "python3"
	if _, err := exec.LookPath("python3"); err != nil {
		if _, err2 := exec.LookPath("python"); err2 == nil {
			pythonCmd = "python"
		}
	}
	if out, err := exec.Command(pythonCmd, "--version").Output(); err == nil {
		runtimes["python"] = strings.TrimSpace(string(out))
	}
	pipCmd := "pip3"
	if _, err := exec.LookPath("pip3"); err != nil {
		if _, err2 := exec.LookPath("pip"); err2 == nil {
			pipCmd = "pip"
		} else {
			pipCmd = pythonCmd + " -m pip"
		}
	}
	runtimes["pip"] = pipCmd
	results["runtimes"] = runtimes

	c.JSON(200, gin.H{"data": results})
}

type DepsRequest struct {
	Type     string   `json:"type"`     // "node" or "python"
	Packages []string `json:"packages"` // package names
}

func InstallDeps(c *gin.Context) {
	var req DepsRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(400, gin.H{"error": "invalid request"})
		return
	}
	if len(req.Packages) == 0 {
		c.JSON(400, gin.H{"error": "no packages specified"})
		return
	}

	os.MkdirAll(DepsDir, 0755)

	var cmd *exec.Cmd
	switch req.Type {
	case "node":
		args := []string{"install", "--prefix", DepsDir, "--no-save"}
		args = append(args, req.Packages...)
		cmd = exec.Command("npm", args...)
	case "python":
		pythonCmd := "python3"
		if _, err := exec.LookPath("python3"); err != nil {
			pythonCmd = "python"
		}
		args := []string{"-m", "pip", "install", "--target", DepsDir, "--break-system-packages"}
		args = append(args, req.Packages...)
		cmd = exec.Command(pythonCmd, args...)
	default:
		c.JSON(400, gin.H{"error": "invalid type, use 'node' or 'python'"})
		return
	}

	out, err := cmd.CombinedOutput()
	if err != nil {
		c.JSON(500, gin.H{"error": "install failed", "output": string(out)})
		return
	}
	c.JSON(200, gin.H{"success": true, "output": string(out)})
}

func UninstallDeps(c *gin.Context) {
	var req DepsRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(400, gin.H{"error": "invalid request"})
		return
	}
	if len(req.Packages) == 0 {
		c.JSON(400, gin.H{"error": "no packages specified"})
		return
	}

	var cmd *exec.Cmd
	switch req.Type {
	case "node":
		args := []string{"uninstall", "--prefix", DepsDir}
		args = append(args, req.Packages...)
		cmd = exec.Command("npm", args...)
	case "python":
		pythonCmd := "python3"
		if _, err := exec.LookPath("python3"); err != nil {
			pythonCmd = "python"
		}
		args := []string{"-m", "pip", "uninstall", "-y", "--target", DepsDir}
		args = append(args, req.Packages...)
		cmd = exec.Command(pythonCmd, args...)
	default:
		c.JSON(400, gin.H{"error": "invalid type, use 'node' or 'python'"})
		return
	}

	out, err := cmd.CombinedOutput()
	if err != nil {
		c.JSON(500, gin.H{"error": "uninstall failed", "output": string(out)})
		return
	}
	c.JSON(200, gin.H{"success": true, "output": string(out)})
}
