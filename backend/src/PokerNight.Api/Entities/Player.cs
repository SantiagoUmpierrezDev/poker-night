using System.ComponentModel.DataAnnotations;

namespace PokerNight.Api.Entities;

public class Player
{
    public Guid Id { get; set; }

    public Guid GroupId { get; set; }
    public Group Group { get; set; } = null!;

    [MaxLength(50)]
    public string DisplayName { get; set; } = string.Empty;

    public bool Archived { get; set; }

    public List<SessionPlayer> SessionPlayer { get; set; } = [];
}
